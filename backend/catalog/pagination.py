from rest_framework.pagination import PageNumberPagination


class CatalogPagination(PageNumberPagination):
    """12 items per page (a 4x3 or 3x4 grid). The client may ask for up to 48."""

    page_size = 12
    page_size_query_param = 'page_size'
    max_page_size = 48
