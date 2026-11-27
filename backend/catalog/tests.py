import shutil
import tempfile
from decimal import Decimal
from io import BytesIO, StringIO
from pathlib import Path
from unittest import mock

from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError
from django.test import TestCase, override_settings
from PIL import Image

from catalog.management.commands.seed_catalog import (
    CATALOG,
    IMAGE_SIZE,
    render_product_image,
    strip_accents,
)
from catalog.models import Category, Product


class TempMediaMixin:
    """Write uploaded files to a temporary MEDIA_ROOT that is removed afterwards."""

    @classmethod
    def setUpClass(cls):
        cls._media_root = tempfile.mkdtemp(prefix='catalog-tests-')
        cls._media_override = override_settings(MEDIA_ROOT=cls._media_root)
        cls._media_override.enable()
        super().setUpClass()

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        cls._media_override.disable()
        shutil.rmtree(cls._media_root, ignore_errors=True)


class CategoryModelTests(TestCase):
    def test_str_returns_name(self):
        category = Category.objects.create(name='Laptops', slug='laptops')
        self.assertEqual(str(category), 'Laptops')

    def test_name_is_unique(self):
        Category.objects.create(name='Audio', slug='audio')
        with self.assertRaises(IntegrityError):
            Category.objects.create(name='Audio', slug='audio-2')

    def test_slug_is_unique(self):
        Category.objects.create(name='Audio', slug='audio')
        with self.assertRaises(IntegrityError):
            Category.objects.create(name='Sonido', slug='audio')

    def test_ordered_by_name(self):
        Category.objects.create(name='Laptops', slug='laptops')
        Category.objects.create(name='Accesorios', slug='accesorios')
        self.assertEqual(
            list(Category.objects.values_list('name', flat=True)),
            ['Accesorios', 'Laptops'],
        )

    def test_spanish_verbose_names(self):
        self.assertEqual(Category._meta.verbose_name, 'categoría')
        self.assertEqual(Category._meta.verbose_name_plural, 'categorías')


class ProductModelTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.category = Category.objects.create(name='Audio', slug='audio')

    def make_product(self, **overrides):
        data = {'category': self.category, 'name': 'Parlante', 'price': Decimal('10.00'), 'stock': 3}
        data.update(overrides)
        return Product.objects.create(**data)

    def test_str_returns_name(self):
        self.assertEqual(str(self.make_product(name='Micrófono USB')), 'Micrófono USB')

    def test_category_exposes_products(self):
        product = self.make_product()
        self.assertEqual(list(self.category.products.all()), [product])

    def test_created_at_is_set(self):
        self.assertIsNotNone(self.make_product().created_at)

    def test_ordered_by_name(self):
        self.make_product(name='Zeta')
        self.make_product(name='Alfa')
        self.assertEqual(list(Product.objects.values_list('name', flat=True)), ['Alfa', 'Zeta'])

    def test_zero_price_is_valid(self):
        product = Product(category=self.category, name='Gratis', price=Decimal('0'), stock=1)
        product.full_clean()

    def test_negative_price_fails_validation(self):
        product = Product(category=self.category, name='Error', price=Decimal('-0.01'), stock=1)
        with self.assertRaises(ValidationError) as ctx:
            product.full_clean()
        self.assertIn('price', ctx.exception.message_dict)

    def test_negative_price_rejected_by_database(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            self.make_product(price=Decimal('-1.00'))

    def test_negative_stock_fails_validation(self):
        product = Product(category=self.category, name='Error', price=Decimal('1'), stock=-1)
        with self.assertRaises(ValidationError) as ctx:
            product.full_clean()
        self.assertIn('stock', ctx.exception.message_dict)

    def test_category_with_products_cannot_be_deleted(self):
        self.make_product()
        with self.assertRaises(ProtectedError):
            self.category.delete()

    def test_image_is_uploaded_to_products_folder(self):
        self.assertEqual(Product._meta.get_field('image').upload_to, 'products/')

    def test_spanish_verbose_names(self):
        self.assertEqual(Product._meta.verbose_name, 'producto')
        self.assertEqual(Product._meta.verbose_name_plural, 'productos')


class SeedCatalogCommandTests(TempMediaMixin, TestCase):
    def run_seed(self):
        out = StringIO()
        call_command('seed_catalog', stdout=out)
        return out.getvalue()

    def image_files(self):
        return sorted(Path(self._media_root, 'products').glob('*'))

    def test_creates_categories_and_products(self):
        output = self.run_seed()
        self.assertEqual(Category.objects.count(), 3)
        self.assertGreaterEqual(Product.objects.count(), 8)
        self.assertEqual(
            set(Category.objects.values_list('name', flat=True)),
            {'Laptops', 'Accesorios', 'Audio'},
        )
        self.assertIn('Catalog ready', output)

    def test_every_category_has_products(self):
        self.run_seed()
        for category in Category.objects.all():
            self.assertTrue(category.products.exists(), category.name)

    def test_every_product_has_a_png_image(self):
        self.run_seed()
        for product in Product.objects.all():
            self.assertTrue(product.image.name.startswith('products/'), product.image.name)
            with Image.open(product.image.path) as image:
                self.assertEqual(image.format, 'PNG')
                self.assertEqual(image.size, IMAGE_SIZE)

    def test_image_background_matches_category_color(self):
        self.run_seed()
        colors = {data['name']: data['color'] for data in CATALOG}
        for product in Product.objects.select_related('category'):
            with Image.open(product.image.path) as image:
                self.assertEqual(image.convert('RGB').getpixel((5, 5)), colors[product.category.name])

    def test_running_twice_does_not_duplicate(self):
        self.run_seed()
        categories = Category.objects.count()
        products = Product.objects.count()
        images = self.image_files()

        self.run_seed()

        self.assertEqual(Category.objects.count(), categories)
        self.assertEqual(Product.objects.count(), products)
        self.assertEqual(self.image_files(), images)
        self.assertEqual(len(images), products)

    def test_regenerates_missing_image_without_renaming(self):
        self.run_seed()
        product = Product.objects.first()
        original_name = product.image.name
        Path(product.image.path).unlink()

        self.run_seed()

        product.refresh_from_db()
        self.assertEqual(product.image.name, original_name)
        self.assertTrue(Path(product.image.path).exists())

    def test_restores_seed_values(self):
        self.run_seed()
        product = Product.objects.get(name='Mouse Inalámbrico')
        product.price = Decimal('1.00')
        product.save()

        self.run_seed()

        product.refresh_from_db()
        self.assertEqual(product.price, Decimal('59.90'))

    def test_strip_accents(self):
        self.assertEqual(strip_accents('Audífonos Inalámbricos'), 'Audifonos Inalambricos')

    def test_renders_with_builtin_font_when_no_truetype_font_exists(self):
        with mock.patch(
            'catalog.management.commands.seed_catalog.FONT_CANDIDATES', ('missing-font.ttf',),
        ):
            png = render_product_image('Audífonos Bluetooth', (0, 0, 0))
        with Image.open(BytesIO(png)) as image:
            self.assertEqual(image.size, IMAGE_SIZE)
