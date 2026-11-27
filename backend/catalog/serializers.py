from decimal import Decimal

from rest_framework import serializers

from .models import Category, Product


class CategorySerializer(serializers.ModelSerializer):
    product_count = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ['id', 'name', 'slug', 'description', 'product_count']

    def get_product_count(self, category) -> int:
        # 1. Annotated by CategoryViewSet (one query for the whole page).
        annotated = getattr(category, 'product_total', None)
        if annotated is not None:
            return annotated
        # 2. Precomputed map given by ProductViewSet, so nested categories in a
        #    product list do not run one COUNT per product.
        counts = self.context.get('category_product_counts')
        if counts is not None:
            return counts.get(category.pk, 0)
        # 3. Single instance without extra information.
        return category.products.count()


class ProductSerializer(serializers.ModelSerializer):
    # Read: the full category object. Write: only its id.
    category = CategorySerializer(read_only=True)
    category_id = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.all(),
        source='category',
        write_only=True,
        error_messages={
            'required': 'La categoría es obligatoria.',
            'does_not_exist': 'La categoría {pk_value} no existe.',
            'incorrect_type': 'La categoría debe indicarse con su id numérico.',
        },
    )
    price = serializers.DecimalField(max_digits=10, decimal_places=2)
    stock = serializers.IntegerField()
    # With the request in the context DRF returns an absolute URL
    # (http://127.0.0.1:8000/media/products/...), which the React client needs.
    image = serializers.ImageField(required=False, use_url=True)

    class Meta:
        model = Product
        fields = [
            'id', 'category', 'category_id', 'name', 'description',
            'price', 'stock', 'image', 'created_at',
        ]
        read_only_fields = ['created_at']

    def validate_price(self, value):
        if value < Decimal('0'):
            raise serializers.ValidationError('El precio no puede ser negativo.')
        return value

    def validate_stock(self, value):
        if value < 0:
            raise serializers.ValidationError('El stock no puede ser negativo.')
        return value
