import unicodedata
from decimal import Decimal
from io import BytesIO

from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils.text import slugify
from PIL import Image, ImageDraw, ImageFont

from catalog.models import Category, Product

IMAGE_SIZE = (600, 400)
TEXT_COLOR = (255, 255, 255)
FONT_SIZE = 44
# Common TrueType fonts (Linux, Windows, macOS). Pillow looks them up in the
# system font folders; the first one found is used.
FONT_CANDIDATES = ('DejaVuSans.ttf', 'arial.ttf', 'Arial.ttf', 'Helvetica.ttc')

# One background color per category so the generated images are recognizable.
CATALOG = [
    {
        'name': 'Laptops',
        'description': 'Portátiles para estudio, trabajo y juegos.',
        'color': (37, 99, 235),
        'products': [
            ('Laptop Ultraligera 14', 'Pantalla de 14", 16 GB de RAM y SSD de 512 GB.', '3299.00', 8),
            ('Laptop Gamer 15.6', 'Gráfica dedicada, pantalla de 144 Hz y 32 GB de RAM.', '5499.90', 4),
            ('Laptop Empresarial 13', 'Ligera, con lector de huella y batería de larga duración.', '4199.00', 6),
        ],
    },
    {
        'name': 'Accesorios',
        'description': 'Periféricos y complementos para tu equipo.',
        'color': (5, 150, 105),
        'products': [
            ('Mouse Inalámbrico', 'Sensor óptico de 1600 DPI y receptor USB.', '59.90', 40),
            ('Teclado Mecánico', 'Switches rojos, retroiluminación y diseño compacto.', '249.00', 15),
            ('Hub USB-C 7 en 1', 'HDMI 4K, lector SD y tres puertos USB 3.0.', '129.50', 25),
        ],
    },
    {
        'name': 'Audio',
        'description': 'Audífonos, parlantes y micrófonos.',
        'color': (219, 39, 119),
        'products': [
            ('Audífonos Bluetooth', 'Cancelación de ruido activa y 30 horas de batería.', '399.00', 12),
            ('Parlante Portátil', 'Resistente al agua (IPX7) con sonido 360°.', '189.90', 20),
            ('Micrófono USB', 'Patrón cardioide, ideal para clases y podcasts.', '279.00', 0),
        ],
    },
]


class Command(BaseCommand):
    help = 'Seeds the catalog with categories and products with generated images. Safe to run many times.'

    @transaction.atomic
    def handle(self, *args, **options):
        created = {'categories': 0, 'products': 0, 'images': 0}

        for category_data in CATALOG:
            category, was_created = Category.objects.update_or_create(
                slug=slugify(category_data['name']),
                defaults={
                    'name': category_data['name'],
                    'description': category_data['description'],
                },
            )
            created['categories'] += was_created

            for name, description, price, stock in category_data['products']:
                product, was_created = Product.objects.update_or_create(
                    category=category,
                    name=name,
                    defaults={
                        'description': description,
                        'price': Decimal(price),
                        'stock': stock,
                    },
                )
                created['products'] += was_created
                if self._ensure_image(product, category_data['color']):
                    created['images'] += 1

        self.stdout.write(self.style.SUCCESS(
            f'Catalog ready: {Category.objects.count()} categories, {Product.objects.count()} products '
            f'(new: {created["categories"]} categories, {created["products"]} products, '
            f'{created["images"]} images).'
        ))

    def _ensure_image(self, product, color):
        """Generate the product image only when it is missing. Returns True if one was written."""
        storage = product.image.storage
        if product.image and storage.exists(product.image.name):
            return False

        filename = f'{slugify(product.name)}.png'
        target = product.image.field.generate_filename(product, filename)
        # Remove a stale file left at the target name so the storage does not
        # create a renamed copy (products/name_AbC123.png) on every run.
        if storage.exists(target):
            storage.delete(target)

        product.image.save(filename, ContentFile(render_product_image(product.name, color)), save=True)
        return True


def render_product_image(text, background):
    """Return PNG bytes with a solid background and the product name centered."""
    image = Image.new('RGB', IMAGE_SIZE, background)
    draw = ImageDraw.Draw(image)
    font, has_accents = load_font()
    if not has_accents:
        text = strip_accents(text)

    lines = wrap_text(draw, text, font, max_width=IMAGE_SIZE[0] - 80)
    line_height = draw.textbbox((0, 0), 'Ag', font=font)[3] + 12
    y = (IMAGE_SIZE[1] - line_height * len(lines)) / 2
    for line in lines:
        width = draw.textlength(line, font=font)
        draw.text(((IMAGE_SIZE[0] - width) / 2, y), line, font=font, fill=TEXT_COLOR)
        y += line_height

    buffer = BytesIO()
    image.save(buffer, format='PNG')
    return buffer.getvalue()


def wrap_text(draw, text, font, max_width):
    """Split text into lines that fit in max_width pixels."""
    lines, current = [], ''
    for word in text.split():
        candidate = f'{current} {word}'.strip()
        if current and draw.textlength(candidate, font=font) > max_width:
            lines.append(current)
            current = word
        else:
            current = candidate
    if current:
        lines.append(current)
    return lines


def load_font():
    """Return (font, supports_accents). Falls back to Pillow's built-in font."""
    for name in FONT_CANDIDATES:
        try:
            return ImageFont.truetype(name, FONT_SIZE), True
        except OSError:
            continue
    # The built-in font has no glyphs for accented letters such as "í".
    return ImageFont.load_default(size=FONT_SIZE), False


def strip_accents(text):
    """'Audífonos' -> 'Audifonos'."""
    decomposed = unicodedata.normalize('NFKD', text)
    return ''.join(char for char in decomposed if not unicodedata.combining(char))
