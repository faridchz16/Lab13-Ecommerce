from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models


class Category(models.Model):
    name = models.CharField('nombre', max_length=100, unique=True)
    slug = models.SlugField('slug', max_length=120, unique=True)
    description = models.TextField('descripción', blank=True)

    class Meta:
        ordering = ['name']
        verbose_name = 'categoría'
        verbose_name_plural = 'categorías'

    def __str__(self):
        return self.name


class Product(models.Model):
    # PROTECT: a category that still has products cannot be deleted by mistake.
    category = models.ForeignKey(
        Category,
        related_name='products',
        on_delete=models.PROTECT,
        verbose_name='categoría',
    )
    name = models.CharField('nombre', max_length=200)
    description = models.TextField('descripción', blank=True)
    price = models.DecimalField(
        'precio',
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0'))],
    )
    stock = models.PositiveIntegerField('stock', default=0)
    image = models.ImageField('imagen', upload_to='products/', blank=True)
    created_at = models.DateTimeField('fecha de creación', auto_now_add=True)

    class Meta:
        ordering = ['name', 'id']
        verbose_name = 'producto'
        verbose_name_plural = 'productos'
        constraints = [
            # The validator protects forms and serializers; the constraint
            # also protects the database from direct writes.
            models.CheckConstraint(
                condition=models.Q(price__gte=0),
                name='catalog_product_price_gte_0',
            ),
        ]

    def __str__(self):
        return self.name
