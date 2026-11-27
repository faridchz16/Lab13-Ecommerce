from django.contrib import admin
from django.db.models import Count
from django.utils.html import format_html

from .models import Category, Product


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'product_count')
    search_fields = ('name', 'description')
    prepopulated_fields = {'slug': ('name',)}

    def get_queryset(self, request):
        return super().get_queryset(request).annotate(product_total=Count('products'))

    @admin.display(description='productos', ordering='product_total')
    def product_count(self, category):
        return category.product_total


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ('image_preview', 'name', 'category', 'price', 'stock', 'created_at')
    list_display_links = ('image_preview', 'name')
    list_filter = ('category',)
    search_fields = ('name', 'description')
    list_select_related = ('category',)
    readonly_fields = ('image_preview', 'created_at')

    @admin.display(description='vista previa')
    def image_preview(self, product):
        if not product.image:
            return '—'
        return format_html(
            '<img src="{}" alt="{}" style="height:48px;width:72px;object-fit:cover;border-radius:4px;">',
            product.image.url,
            product.name,
        )
