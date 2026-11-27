from decimal import Decimal

from django.core.files.uploadedfile import SimpleUploadedFile
from django.db.models import Count
from django.test import TestCase
from rest_framework.test import APIRequestFactory

from catalog.models import Category, Product
from catalog.serializers import CategorySerializer, ProductSerializer
from catalog.testing import TempMediaMixin, make_png_upload


class CategorySerializerTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.category = Category.objects.create(name='Audio', slug='audio', description='Sonido')
        Product.objects.create(category=cls.category, name='Parlante', price=Decimal('10'), stock=1)
        Product.objects.create(category=cls.category, name='Micrófono', price=Decimal('20'), stock=1)

    def test_fields(self):
        data = CategorySerializer(self.category).data
        self.assertEqual(
            data,
            {'id': self.category.id, 'name': 'Audio', 'slug': 'audio', 'description': 'Sonido', 'product_count': 2},
        )

    def test_product_count_uses_annotation(self):
        category = Category.objects.annotate(product_total=Count('products')).get(pk=self.category.pk)
        with self.assertNumQueries(0):
            self.assertEqual(CategorySerializer(category).data['product_count'], 2)

    def test_product_count_uses_context_map(self):
        serializer = CategorySerializer(self.category, context={'category_product_counts': {self.category.pk: 7}})
        with self.assertNumQueries(0):
            self.assertEqual(serializer.data['product_count'], 7)

    def test_product_count_is_read_only(self):
        serializer = CategorySerializer(data={'name': 'Cámaras', 'slug': 'camaras', 'product_count': 99})
        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertNotIn('product_count', serializer.validated_data)

    def test_duplicate_slug_is_rejected(self):
        serializer = CategorySerializer(data={'name': 'Otro', 'slug': 'audio'})
        self.assertFalse(serializer.is_valid())
        self.assertIn('slug', serializer.errors)


class ProductSerializerTests(TempMediaMixin, TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.category = Category.objects.create(name='Laptops', slug='laptops')
        cls.product = Product.objects.create(
            category=cls.category, name='Laptop 14', description='Ligera', price=Decimal('3299.00'), stock=5,
        )

    def setUp(self):
        self.request = APIRequestFactory().get('/api/products/')

    def valid_payload(self, **overrides):
        data = {'category_id': self.category.id, 'name': 'Mouse', 'price': '59.90', 'stock': 10}
        data.update(overrides)
        return data

    # Read

    def test_nests_full_category_on_read(self):
        data = ProductSerializer(self.product, context={'request': self.request}).data
        self.assertEqual(
            data['category'],
            {'id': self.category.id, 'name': 'Laptops', 'slug': 'laptops', 'description': '', 'product_count': 1},
        )
        self.assertNotIn('category_id', data)

    def test_output_fields(self):
        data = ProductSerializer(self.product, context={'request': self.request}).data
        self.assertEqual(
            set(data),
            {'id', 'category', 'name', 'description', 'price', 'stock', 'image', 'created_at'},
        )
        self.assertEqual(data['price'], '3299.00')
        self.assertEqual(data['stock'], 5)

    def test_image_is_absolute_url(self):
        self.product.image.save('laptop.png', make_png_upload(), save=True)
        data = ProductSerializer(self.product, context={'request': self.request}).data
        self.assertTrue(data['image'].startswith('http://testserver/media/products/'), data['image'])

    def test_image_is_none_when_missing(self):
        data = ProductSerializer(self.product, context={'request': self.request}).data
        self.assertIsNone(data['image'])

    # Write

    def test_creates_with_category_id(self):
        serializer = ProductSerializer(data=self.valid_payload())
        self.assertTrue(serializer.is_valid(), serializer.errors)
        product = serializer.save()
        self.assertEqual(product.category, self.category)
        self.assertEqual(product.price, Decimal('59.90'))

    def test_creates_with_uploaded_image(self):
        serializer = ProductSerializer(data=self.valid_payload(image=make_png_upload('mouse.png')))
        self.assertTrue(serializer.is_valid(), serializer.errors)
        product = serializer.save()
        self.assertTrue(product.image.name.startswith('products/mouse'), product.image.name)

    def test_rejects_file_that_is_not_an_image(self):
        fake = SimpleUploadedFile('notes.png', b'not an image', content_type='image/png')
        serializer = ProductSerializer(data=self.valid_payload(image=fake))
        self.assertFalse(serializer.is_valid())
        self.assertIn('image', serializer.errors)

    def test_category_id_is_required(self):
        payload = self.valid_payload()
        del payload['category_id']
        serializer = ProductSerializer(data=payload)
        self.assertFalse(serializer.is_valid())
        self.assertEqual(serializer.errors['category_id'], ['La categoría es obligatoria.'])

    def test_unknown_category_id_is_rejected(self):
        serializer = ProductSerializer(data=self.valid_payload(category_id=9999))
        self.assertFalse(serializer.is_valid())
        self.assertEqual(serializer.errors['category_id'], ['La categoría 9999 no existe.'])

    def test_nested_category_is_ignored_on_write(self):
        other = Category.objects.create(name='Audio', slug='audio')
        serializer = ProductSerializer(data=self.valid_payload(category={'id': other.id}))
        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertEqual(serializer.save().category, self.category)

    def test_negative_price_is_rejected(self):
        serializer = ProductSerializer(data=self.valid_payload(price='-0.01'))
        self.assertFalse(serializer.is_valid())
        self.assertEqual(serializer.errors['price'], ['El precio no puede ser negativo.'])

    def test_zero_price_is_accepted(self):
        serializer = ProductSerializer(data=self.valid_payload(price='0'))
        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_price_must_be_a_number(self):
        serializer = ProductSerializer(data=self.valid_payload(price='abc'))
        self.assertFalse(serializer.is_valid())
        self.assertIn('price', serializer.errors)

    def test_price_with_too_many_decimals_is_rejected(self):
        serializer = ProductSerializer(data=self.valid_payload(price='10.999'))
        self.assertFalse(serializer.is_valid())
        self.assertIn('price', serializer.errors)

    def test_negative_stock_is_rejected(self):
        serializer = ProductSerializer(data=self.valid_payload(stock=-1))
        self.assertFalse(serializer.is_valid())
        self.assertEqual(serializer.errors['stock'], ['El stock no puede ser negativo.'])

    def test_partial_update_keeps_category(self):
        serializer = ProductSerializer(self.product, data={'stock': 0}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        product = serializer.save()
        self.assertEqual(product.stock, 0)
        self.assertEqual(product.category, self.category)
