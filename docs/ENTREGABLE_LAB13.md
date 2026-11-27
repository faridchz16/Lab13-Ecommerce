# Entregable — Laboratorio 13: estructura principal de una tienda en línea

**Curso:** Desarrollo de Aplicaciones Empresariales (4-C24-A) · **Semana:** 13 · **Docente:** Michael Montgomery Rosell
**Alumno:** Farid Chávez Campos
**Repositorio:** <https://github.com/faridchz16/Lab13-Ecommerce> (parte del proyecto del Lab 12, con todo su historial)

El laboratorio añade a la aplicación de cuestionarios del Lab 12 un **catálogo de productos**: la app Django `catalog` (modelos, admin, API REST y datos de ejemplo) y, en React, una capa de servicios, el catálogo con filtro por categoría y el alta, edición y borrado de productos. La aplicación de cuestionarios sigue funcionando: sus 20 pruebas de Django y 28 de Vitest pasan sin cambios.

Reglas seguidas en todo el laboratorio: un commit por paso con mensaje en español; código, nombres y comentarios en inglés; documentación en español; el token real solo en archivos ignorados por git (`backend/.env`, `frontend/.env.local`).

| Paso | Tema | Commit |
|---|---|---|
| 1 | App `catalog` con `Category` y `Product` | `e0992ca` |
| 2 | Migración y panel de administración | `32421e9` |
| 3 | Datos de ejemplo con `seed_catalog` | `170e3bb` |
| 4 | Serializadores con la categoría anidada | `fdf4dd2` |
| 5 | API REST `/api/categories/` y `/api/products/` | `591066b` |
| 6 | Cliente de Axios en `src/services` | `81586c4` |
| 7 | Servicios de productos, categorías y exámenes | `b2dbe29` |
| 8 | Página del catálogo con tarjetas | `32b6d9f` |
| 9 | Filtro por categoría | `2fdcd27` |
| 10 | Formulario de alta | `1a02e2a` |
| 11 | Edición y borrado desde el catálogo | `e677039` |
| 12 | Evidencias y correcciones visuales | `6298348` |

Las capturas están en [`docs/evidencias/lab13/`](evidencias/lab13).

---

## Paso 1 — App `catalog` con los modelos `Category` y `Product`

**Qué se hizo.** `python manage.py startapp catalog`, registro en `INSTALLED_APPS`, Pillow en `requirements.txt`, `MEDIA_URL`/`MEDIA_ROOT` en `settings.py`, servicio de medios en desarrollo en `config/urls.py` y `backend/media/` en `.gitignore`.

**Código relevante** — [`backend/catalog/models.py`](../backend/catalog/models.py):

```python
class Category(models.Model):
    name = models.CharField('nombre', max_length=100, unique=True)
    slug = models.SlugField('slug', max_length=120, unique=True)
    description = models.TextField('descripción', blank=True)

    class Meta:
        ordering = ['name']
        verbose_name = 'categoría'
        verbose_name_plural = 'categorías'


class Product(models.Model):
    # PROTECT: a category that still has products cannot be deleted by mistake.
    category = models.ForeignKey(Category, related_name='products', on_delete=models.PROTECT, verbose_name='categoría')
    price = models.DecimalField('precio', max_digits=10, decimal_places=2,
                                validators=[MinValueValidator(Decimal('0'))])
    stock = models.PositiveIntegerField('stock', default=0)
    image = models.ImageField('imagen', upload_to='products/', blank=True)
    created_at = models.DateTimeField('fecha de creación', auto_now_add=True)

    class Meta:
        ordering = ['name', 'id']
        constraints = [models.CheckConstraint(condition=models.Q(price__gte=0), name='catalog_product_price_gte_0')]
```

```python
# config/urls.py — static() returns [] when DEBUG is off.
urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
```

**Captura.** [`18_estructura.txt`](evidencias/lab13/18_estructura.txt) (la app dentro del proyecto) y [`01_admin_categorias.png`](evidencias/lab13/01_admin_categorias.png) (los nombres en español de los modelos).

**Explicación.**
- Modelos en singular, con `__str__`, orden por nombre y `verbose_name` en español para que el admin se lea bien.
- `related_name="products"` permite escribir `category.products.all()`.
- El precio negativo se rechaza con un validador (formularios y `full_clean`) y además con un `CheckConstraint`, que protege la base de datos aunque se escriba directamente en ella.
- `PROTECT` impide borrar una categoría que todavía tiene productos.
- La imagen es opcional para poder dar de alta un producto sin foto.

**Casos de prueba** (`catalog/tests.py`):
- `__str__`, orden por nombre y nombres en español de los dos modelos.
- `name` y `slug` únicos (`IntegrityError`).
- `category.products` devuelve los productos de la categoría.
- Precio `0` válido; precio `-0.01` rechazado por `full_clean` y precio `-1` rechazado por la base de datos.
- Stock negativo rechazado; borrar una categoría con productos lanza `ProtectedError`.

## Paso 2 — Migración y panel de administración

**Qué se hizo.** `makemigrations catalog` (migración versionada `0001_initial.py`) y registro de los dos modelos en el admin.

**Código relevante** — [`backend/catalog/admin.py`](../backend/catalog/admin.py):

```python
@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ('image_preview', 'name', 'category', 'price', 'stock', 'created_at')
    list_filter = ('category',)
    search_fields = ('name', 'description')
    list_select_related = ('category',)

    @admin.display(description='vista previa')
    def image_preview(self, product):
        if not product.image:
            return '—'
        return format_html('<img src="{}" alt="{}" style="height:48px;width:72px;object-fit:cover;border-radius:4px;">',
                           product.image.url, product.name)
```

`CategoryAdmin` usa `prepopulated_fields = {'slug': ('name',)}` y muestra el número de productos con una anotación `Count('products')`.

**Captura.** [`01_admin_categorias.png`](evidencias/lab13/01_admin_categorias.png) y [`02_admin_productos_filtros.png`](evidencias/lab13/02_admin_productos_filtros.png).

**Explicación.** El admin es la herramienta interna de la tienda:
- El filtro lateral «Por categoría» y la búsqueda por nombre y descripción ayudan a encontrar productos.
- La vista previa permite revisar las imágenes sin abrir cada producto.
- El slug se rellena solo a partir del nombre.
- `format_html` escapa los valores, así que un nombre con HTML no se interpreta como código.

**Casos de prueba.**
- `makemigrations --check` no detecta cambios pendientes.
- Se comprobó que el listado, el alta y el filtro del admin responden 200 (verificación manual con el cliente de pruebas de Django).

## Paso 3 — Datos de ejemplo con `seed_catalog`

**Qué se hizo.** El comando `python manage.py seed_catalog` crea 3 categorías (Laptops, Accesorios y Audio) y 9 productos. Cada producto tiene un PNG de 600×400 generado con Pillow, con un color de fondo por categoría y el nombre centrado.

**Código relevante** — [`seed_catalog.py`](../backend/catalog/management/commands/seed_catalog.py):

```python
category, was_created = Category.objects.update_or_create(
    slug=slugify(category_data['name']),
    defaults={'name': category_data['name'], 'description': category_data['description']},
)
product, was_created = Product.objects.update_or_create(
    category=category, name=name,
    defaults={'description': description, 'price': Decimal(price), 'stock': stock},
)

def _ensure_image(self, product, color):
    """Generate the product image only when it is missing."""
    if product.image and storage.exists(product.image.name):
        return False
    target = product.image.field.generate_filename(product, filename)
    if storage.exists(target):   # avoid renamed copies (name_AbC123.png)
        storage.delete(target)
    product.image.save(filename, ContentFile(render_product_image(product.name, color)), save=True)
```

**Captura.** [`02_admin_productos_filtros.png`](evidencias/lab13/02_admin_productos_filtros.png) y [`06_catalogo.png`](evidencias/lab13/06_catalogo.png) (las imágenes generadas).

**Explicación.**
- **Se puede ejecutar varias veces:** `update_or_create` busca cada categoría por slug y cada producto por categoría y nombre, y la imagen solo se genera si falta, siempre con el mismo nombre de archivo.
- **Acentos:** la fuente por defecto de Pillow no tiene «í» ni «ó». Se usa una fuente TrueType del sistema (DejaVu Sans o Arial); si no hay ninguna, se usa la de Pillow y se quitan los acentos.

**Casos de prueba** (`catalog/tests.py`). Usan un `MEDIA_ROOT` temporal para no ensuciar `backend/media/`.
- 3 categorías y al menos 8 productos; todas las categorías tienen productos.
- Cada imagen es un PNG de 600×400 y su fondo es el color de su categoría.
- Una segunda ejecución no duplica registros ni archivos.
- Si se borra una imagen, se regenera con el mismo nombre.
- Los valores originales del producto se restauran.
- Funciona también con la fuente de reserva.

## Paso 4 — Serializadores con la categoría anidada

**Qué se hizo.** `CategorySerializer` (id, name, slug, description, product_count) y `ProductSerializer`: categoría completa al leer, `category_id` al escribir, URL absoluta de la imagen y validación de precio y existencias.

**Código relevante** — [`backend/catalog/serializers.py`](../backend/catalog/serializers.py):

```python
class ProductSerializer(serializers.ModelSerializer):
    # Read: the full category object. Write: only its id.
    category = CategorySerializer(read_only=True)
    category_id = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.all(), source='category', write_only=True,
        error_messages={'required': 'La categoría es obligatoria.',
                        'does_not_exist': 'La categoría {pk_value} no existe.'},
    )
    image = serializers.ImageField(required=False, use_url=True)

    def validate_price(self, value):
        if value < Decimal('0'):
            raise serializers.ValidationError('El precio no puede ser negativo.')
        return value
```

`product_count` usa, en este orden: la anotación del `CategoryViewSet`, un mapa precalculado que le pasa el `ProductViewSet` y, como último recurso, un `COUNT`. Así un listado de productos no hace un `COUNT` por cada tarjeta.

**Captura.** [`03_api_productos_anidado.png`](evidencias/lab13/03_api_productos_anidado.png) y [`04_api_categorias.png`](evidencias/lab13/04_api_categorias.png).

**Explicación.** La lectura y la escritura son asimétricas a propósito:
- **Al leer**, el cliente necesita el nombre de la categoría para pintar la tarjeta, así que se envía completa.
- **Al escribir**, basta con el id. `source="category"` hace que `category_id` llene el mismo campo del modelo.
- Con la petición en el contexto, DRF devuelve la URL absoluta (`http://127.0.0.1:8000/media/...`), que React puede usar tal cual en `<img src>`.

**Casos de prueba** (`catalog/test_serializers.py`, 21 pruebas):
- Campos y `product_count`, sin consultas extra cuando hay anotación o mapa.
- La categoría anidada aparece en la salida y `category_id` no aparece.
- La imagen se devuelve como URL absoluta, o `null` si no hay.
- Crear con `category_id` y subir una imagen; se rechaza un archivo que no es imagen.
- `category_id` es obligatorio y debe existir; una `category` anidada enviada al escribir se ignora.
- Precio negativo, `0`, texto y con tres decimales; stock negativo; actualización parcial.

## Paso 5 — API REST del catálogo

**Qué se hizo.** `CategoryViewSet` y `ProductViewSet` (`ModelViewSet`) publicados con un `DefaultRouter` bajo `/api/`, junto a las rutas del quiz.

**Código relevante** — [`backend/catalog/views.py`](../backend/catalog/views.py):

```python
class ProductViewSet(viewsets.ModelViewSet):
    # select_related brings the nested category in the same query as the products.
    queryset = Product.objects.select_related('category').order_by('name', 'id')
    serializer_class = ProductSerializer
    permission_classes = [QuizPermission]          # same policy as the quiz API
    pagination_class = CatalogPagination           # 12 per page
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ['category']                # ?category=<id>
    search_fields = ['name']
```

`CategoryViewSet.destroy` convierte `ProtectedError` en `409 Conflict` con el mensaje «No se puede eliminar una categoría que tiene productos.».

**Captura.** [`03_api_productos_anidado.png`](evidencias/lab13/03_api_productos_anidado.png), [`04_api_categorias.png`](evidencias/lab13/04_api_categorias.png) y [`14_django_tests.txt`](evidencias/lab13/14_django_tests.txt).

**Explicación.**
- **Consultas fijas:** el listado de productos hace siempre 3 consultas SQL (total, productos con su categoría y conteos por categoría), sin importar cuántos productos haya.
- **Permisos:** se reutiliza `QuizPermission`. Cualquiera puede leer y escribir requiere token de profe; el grupo agente crea y edita pero no borra.
- **Raíz de la API:** la del catálogo se desactiva (`include_root_view = False`) porque la del quiz ya ocupa `/api/` y Django nunca llegaría a la segunda.

**Casos de prueba** (`catalog/test_api.py`, 28 pruebas):
- **Listado:** es público y trae la categoría anidada en **una sola petición** con `assertNumQueries(3)`; el número de consultas no crece con más productos.
- **Paginación, filtro y búsqueda:** 12 por página y tope de 48; `?category=` filtra y un id inexistente devuelve `400`; búsqueda por nombre; detalle de un producto.
- **Escritura:** crear con `category_id` (JSON) y con imagen (multipart), con los errores `400` correspondientes; modificar con PUT y PATCH; borrar.
- **Sin permiso:** sin token o con un token inválido se responde `401`, un usuario sin grupo recibe `403` y el agente no puede borrar.
- **Categorías:** listado con `product_count`, creación con token y `409` al borrar una que tiene productos.
- **Quiz:** `/api/`, `/api/exams/` y `/api/questions/` siguen funcionando.

## Paso 6 — Cliente de Axios en `src/services`

**Qué se hizo.** `src/api/client.js` y `src/api/config.js` se movieron con `git mv` a `src/services/apiClient.js` y `src/services/config.js`, conservando el historial. El código del Lab 12 se actualizó para usarlos.

**Código relevante** — [`frontend/src/services/config.js`](../frontend/src/services/config.js):

```js
// Single place where the API connection is configured. Components never write URLs.
export const API_BASE_URL = (import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000/api').replace(/\/+$/, '');
export const API_TOKEN = import.meta.env.VITE_API_TOKEN ?? '';
export const API_TIMEOUT_MS = 8000;
```

**Captura.** [`15_npm_test.txt`](evidencias/lab13/15_npm_test.txt): las 28 pruebas del Lab 12 siguen pasando.

**Explicación.** La dirección base, el token y el timeout viven en un solo archivo. Ningún componente escribe URLs ni crea su propia instancia de Axios.

**Casos de prueba.** Las 28 pruebas del Lab 12 (listado, formulario, `Pagination`, `DeleteButton`, `ErrorMessage` y `parseApiError`) pasan sin cambios después de mover los archivos.

## Paso 7 — Servicios de productos, categorías y exámenes

**Qué se hizo.**
- `productService` y `categoryService` ofrecen `list` (con filtros y página), `get`, `create`, `update` (PATCH) y `remove`.
- El servicio de exámenes pasó a `examService.js` y `errors.js` también se movió a `services/`; la carpeta `api/` desapareció.

**Código relevante** — [`requestUtils.js`](../frontend/src/services/requestUtils.js) y [`productService.js`](../frontend/src/services/productService.js):

```js
export function toRequestBody(payload, fileField = 'image') {
  const entries = Object.entries(payload).filter(([key, value]) => {
    if (value === undefined || value === null) return false;
    return key !== fileField || isFile(value);   // the current image URL is never sent back
  });
  if (!entries.some(([, value]) => isFile(value))) {
    return Object.fromEntries(entries);          // JSON
  }
  const formData = new FormData();                // multipart/form-data
  for (const [key, value] of entries) formData.append(key, isFile(value) ? value : String(value));
  return formData;
}

async create(product) {
  const response = await apiClient.post(PRODUCTS_PATH, toRequestBody(product));
  return response.data;
},
```

**Error encontrado y corregido.** `apiClient` fijaba `Content-Type: application/json` en todas las peticiones. Con esa cabecera, Axios convierte el `FormData` en JSON (`axios/lib/defaults/index.js`) y la imagen no llegaría al servidor. Se quitó la cabecera: Axios sigue enviando los objetos como JSON y el navegador pone `multipart/form-data` con su *boundary*.

**Captura.** [`16_lint.txt`](evidencias/lab13/16_lint.txt) y [`15_npm_test.txt`](evidencias/lab13/15_npm_test.txt).

**Explicación.**
- Se buscó en el código y ningún componente, página ni hook importa `axios` ni `apiClient`.
- Para que la regla se mantenga en el futuro, ESLint la impone con `no-restricted-imports` en `components/`, `pages/`, `hooks/`, `App.jsx` y `main.jsx`.

**Casos de prueba** (29 pruebas, `services/*.test.js`), con `apiClient` simulado:
- **Parámetros:** página, búsqueda (sin espacios), categoría y `page_size`; los filtros vacíos no se envían.
- **Operaciones:** `get`, `create` (JSON sin imagen y `FormData` con imagen) y `update` (PATCH en JSON o `FormData`); la URL de la imagen actual no se reenvía.
- **Borrado y errores:** `remove` funciona y los errores (`400`, `409`) llegan a quien llama.
- **`apiClient` real:** usa la URL y el timeout de `config.js` y deja el `FormData` intacto. Esta prueba falla si se vuelve a poner la cabecera JSON.

## Paso 8 — Página del catálogo con tarjetas

**Qué se hizo.**
- Ruta `/catalogo` con el enlace «Catálogo» en la cabecera.
- `pages/CatalogPage`, el hook `useProducts`, y los componentes `ProductCard`, `ProductGrid` y `ProductGridSkeleton`.
- Se reutilizan `ErrorMessage` y `Pagination` del Lab 12; a `Pagination` se le añadió la prop `itemLabel`.

**Código relevante** — [`frontend/src/hooks/useProducts.js`](../frontend/src/hooks/useProducts.js):

```js
useEffect(() => {
  if (!enabled) return undefined;
  // Aborting on cleanup cancels the HTTP request when the page unmounts or the params change.
  const controller = new AbortController();
  productService
    .list({ page, search, category, signal: controller.signal })
    .then((payload) => setResult({ key: requestKey, data: payload, error: null }))
    .catch((err) => {
      const parsed = parseApiError(err);          // null for cancelled requests
      if (parsed) setResult({ key: requestKey, data: null, error: parsed });
    });
  return () => controller.abort();
}, [page, search, category, enabled, requestKey]);
```

`ProductCard` formatea el precio con `Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })` → `S/ 3,299.00` y muestra las existencias en tres niveles: «12 unidades disponibles», «Últimas 3 unidades» y «Agotado».

**Captura.** [`05_catalogo_cargando.png`](evidencias/lab13/05_catalogo_cargando.png), [`06_catalogo.png`](evidencias/lab13/06_catalogo.png), [`08_catalogo_error.png`](evidencias/lab13/08_catalogo_error.png) (con Django apagado) y [`13_catalogo_movil.png`](evidencias/lab13/13_catalogo_movil.png).

**Explicación.**
- **Tres estados:** esqueleto de tarjetas mientras carga, cuadrícula con datos y error explicado con «Reintentar»; además, un estado vacío.
- **Carga derivada:** `isLoading` se calcula comparando la petición pedida con la última respondida, en lugar de hacer `setState` dentro del efecto.
- **Cuadrícula responsive:** pasa de 4 columnas a 1 en móvil.
- **La página se guarda en la URL**, así que recargar mantiene la vista.

**Casos de prueba** (`CatalogPage.test.jsx`, `ProductCard.test.jsx`, `currency.test.js`, con los servicios simulados):
- **Estados:** esqueleto mientras carga; tarjetas con imagen, categoría anidada, precio en soles y existencias.
- **Petición:** se pide la página que indica la URL y la petición se cancela al desmontar (`signal.aborted`).
- **Navegación:** paginación y botón Actualizar.
- **Errores:** error de red con reintento y error `500` con su código; estado vacío.
- **Ruta:** se llega desde el enlace de la cabecera.

## Paso 9 — Filtro por categoría

**Qué se hizo.**
- Las categorías se cargan con `categoryService.listAll`, que recorre todas las páginas. Nunca están escritas en el código.
- Se muestran como botones: «Todas» y uno por categoría, cada uno con su número de productos.
- Al elegir una, el servidor filtra con `GET /api/products/?category=<id>` y la URL guarda `?categoria=<slug>`.

**Código relevante** — [`frontend/src/pages/CatalogPage/CatalogPage.jsx`](../frontend/src/pages/CatalogPage/CatalogPage.jsx):

```js
const slug = searchParams.get('categoria') ?? '';
const selectedCategory = slug && categories ? (categories.find((item) => item.slug === slug) ?? null) : null;
const isUnknownSlug = Boolean(slug && categories && !selectedCategory);
// With a slug in the URL, products wait until it is resolved to an id.
const isWaitingForCategory = Boolean(slug) && !selectedCategory;

const { data, isLoading, error, reload } = useProducts({
  page,
  category: selectedCategory?.id ?? '',
  enabled: !isWaitingForCategory,
});
```

**Captura.** [`07_filtro_categoria.png`](evidencias/lab13/07_filtro_categoria.png).

**Explicación.**
- **Slug en la URL:** es legible y se puede compartir (`/catalogo?categoria=audio`), pero la API filtra por id. Por eso, si la URL trae un slug, la página espera a que lleguen las categorías para traducirlo y solo entonces pide los productos, sin pedir antes todo el catálogo.
- **Slug que no existe:** se explica con un botón «Ver todos los productos».
- **Paginación:** al cambiar de categoría se vuelve a la página 1, y al paginar se conserva la categoría.
- **Accesibilidad:** el botón activo lleva `aria-pressed` y cada botón se anuncia como «Audio, 3 productos».

**Casos de prueba** (11 pruebas del filtro). Usan categorías con nombres que no existen en la aplicación, para demostrar que salen de la API.
- Los botones con sus contadores y el texto de carga.
- Que se pida `category=<id>` y que el slug quede en la URL; «Todas» vuelve al listado completo.
- Un enlace compartido no pide antes el catálogo completo.
- Volver a la página 1 al cambiar de categoría y conservar la categoría al paginar.
- Categoría vacía y slug desconocido.
- Fallo de categorías con y sin slug en la URL; `listAll` recorre todas las páginas.

## Paso 10 — Formulario de alta de productos

**Qué se hizo.**
- `/catalogo/nuevo` con `pages/ProductFormPage`: un formulario controlado con nombre, descripción, precio, existencias e imagen con vista previa.
- La lista desplegable de categorías se llena con `categoryService`.
- El envío se hace con `productService.create`, que manda `FormData` cuando hay imagen.

**Código relevante** — [`ProductFormPage.jsx`](../frontend/src/pages/ProductFormPage/ProductFormPage.jsx):

```js
const payload = {
  ...form,
  // Omitted when empty so the API answers "La categoría es obligatoria."
  category_id: form.category_id || undefined,
  image: image.file ?? undefined,
};
const saved = isEdit ? await productService.update(product.id, payload) : await productService.create(payload);
navigate('/catalogo', { state: { notice: { type: 'success', text } } });
```

**Captura.** [`09_formulario_alta.png`](evidencias/lab13/09_formulario_alta.png) y [`10_producto_creado.png`](evidencias/lab13/10_producto_creado.png).

**Explicación.**
- **Validación:** la hace la API. Sus mensajes `400` se muestran bajo cada campo, con `aria-invalid` y `aria-describedby`.
- **Envío:** mientras se guarda, el botón muestra «Guardando…» y queda deshabilitado junto con los campos, así que no hay doble envío.
- **Vista previa:** usa `URL.createObjectURL` y se libera con `revokeObjectURL` al cambiar o quitar la imagen y al salir de la página.
- **Al terminar:** el catálogo muestra «Se creó el producto “…” (#id)».

**Casos de prueba** (13 pruebas). Simulan `apiClient` y no los servicios, así que comprueban lo que se enviaría al servidor de verdad:
- **Categorías:** se cargan desde la API.
- **Imagen:** vista previa, quitarla y liberarla, y rechazo de un archivo que no es imagen.
- **Envío:** con imagen llega un `FormData` con todos los campos y el archivo; sin imagen, JSON.
- **Estado durante el envío:** botón y campos deshabilitados, sin doble envío.
- **Errores:** mensajes bajo los cinco campos; una categoría vacía no se envía; un `401` se muestra arriba sin perder lo escrito.
- **Otros:** reintento de las categorías y botón Cancelar.

## Paso 11 — Edición y borrado desde el catálogo

**Qué se hizo.**
- `ProductFormPage` atiende también `/catalogo/:id/editar`: carga con `productService.get` y guarda con `update` (PATCH). La imagen es opcional al editar.
- Cada tarjeta tiene «Editar» y «Eliminar», con la confirmación en dos pasos de `DeleteButton` (del Lab 12, sin `window.confirm`).

**Código relevante** — [`CatalogPage.jsx`](../frontend/src/pages/CatalogPage/CatalogPage.jsx):

```js
// Deleted products disappear from the current page without a new request.
const [removed, setRemoved] = useState({ data: null, ids: [] });
const removedIds = removed.data === data ? removed.ids : [];
const products = data ? data.results.filter((item) => !removedIds.includes(item.id)) : [];

const handleDelete = async (product) => {
  setDeletingId(product.id);
  try {
    await productService.remove(product.id);
    setRemoved((current) => ({ data, ids: current.data === data ? [...current.ids, product.id] : [product.id] }));
    setNotice({ type: 'success', text: `Se eliminó el producto “${product.name}”.` });
    categoriesState.reload();                       // filter counts changed
  } catch (err) {
    setDeleteErrors((current) => ({ ...current, [product.id]: parseApiError(err) }));
  } finally {
    setDeletingId(null);
  }
};
```

**Captura.** [`11_editar_producto.png`](evidencias/lab13/11_editar_producto.png) y [`12_producto_borrado.png`](evidencias/lab13/12_producto_borrado.png).

**Explicación.**
- **Formulario compartido:** la página carga el producto y monta el formulario con `key={product.id}`, de modo que su estado empieza ya con los datos, sin copiarlos dentro de un efecto.
- **Imagen al editar:** se muestra la actual; si no se elige otra, el PATCH no la envía y el servidor la conserva.
- **Borrado:**
  - La tarjeta desaparece sin volver a pedir el listado y se actualizan el contador y el filtro.
  - Si falla, el error (por ejemplo `403` o la red) se explica dentro de la propia tarjeta.
  - Si era la última tarjeta de la página, se vuelve a la página anterior o se traen los productos siguientes.

**Casos de prueba.**
- **Edición** (7): carga y rellena el formulario; PATCH en JSON sin imagen y `FormData` con imagen nueva; volver a la imagen actual; errores `400` bajo el campo; botón deshabilitado; producto `404` con reintento.
- **Borrado** (8 en la página y 3 en la tarjeta):
  - La confirmación se puede cancelar y «Eliminando…» se muestra mientras borra.
  - La tarjeta desaparece sin recargar el listado y se actualizan el contador y las categorías.
  - Un error `403` deja la tarjeta y lo explica; también se prueba el error de red.
  - Última tarjeta de la página 2, página 1 que queda vacía y catálogo que queda vacío.
- **Ruta:** `/catalogo/:id/editar` desde `App`.

## Paso 12 — Evidencias y correcciones visuales

**Qué se hizo.**
- **Capturas:** con Django (`seed_catalog`) y Vite reales se tomaron 13 capturas con Playwright (`npx -y playwright`, sin añadirlo a `package.json`). El admin se fotografió con un superusuario creado solo para la captura y borrado después.
- **Salidas:** se guardaron las de las pruebas, el lint, el build y la estructura.
- **Revisión:** cada captura se abrió para revisarla. Con lo que se vio se corrigió:
  1. **Filtro:** al elegir una categoría, el texto blanco aparecía un instante sobre el fondo todavía blanco, porque solo se animaba el fondo. Ahora el color se anima a la vez.
  2. **Botón de archivo:** el botón nativo dependía del idioma del navegador («Choose File»). Se reemplazó por un botón «Elegir imagen»/«Cambiar imagen» que abre el mismo `<input type="file">`, que sigue siendo accesible.
  3. **Error duplicado con Django apagado:** salían dos avisos por la misma causa (categorías y productos). Ahora se muestra uno solo y su «Reintentar» vuelve a pedir ambas cosas.

**Captura.** Todas las de [`docs/evidencias/lab13/`](evidencias/lab13):

| Archivo | Muestra |
|---|---|
| `01_admin_categorias.png` | Admin de categorías con su número de productos |
| `02_admin_productos_filtros.png` | Admin de productos con vista previa y filtro por categoría |
| `03_api_productos_anidado.png` | `/api/products/` con la categoría anidada |
| `04_api_categorias.png` | `/api/categories/` con `product_count` |
| `05_catalogo_cargando.png` | Esqueleto de carga |
| `06_catalogo.png` | Cuadrícula de productos |
| `07_filtro_categoria.png` | Filtro «Audio» (`?categoria=audio`) |
| `08_catalogo_error.png` | Django apagado: error explicado con Reintentar |
| `09_formulario_alta.png` | Formulario de alta con vista previa |
| `10_producto_creado.png` | Aviso de creación y nueva tarjeta |
| `11_editar_producto.png` | Edición con la imagen actual |
| `12_producto_borrado.png` | Tarjeta eliminada sin recargar |
| `13_catalogo_movil.png` | Catálogo a 390 px |
| `14_django_tests.txt` | `python manage.py test -v 2` — 94 pruebas, OK |
| `15_npm_test.txt` | `npm test` — 124 pruebas en 16 archivos |
| `16_lint.txt` | `npm run lint` — sin errores |
| `17_build.txt` | `npm run build` |
| `18_estructura.txt` | Árbol del proyecto sin `node_modules`, `.venv` ni `media` |

**Explicación.** Las capturas recorren el flujo completo contra el servidor real: el producto «Webcam Full HD» se crea, se edita y se borra, y el catálogo queda como estaba (9 productos).

**Casos de prueba.** Una prueba nueva comprueba que, si fallan a la vez productos y categorías, se muestra un único error y que «Reintentar» vuelve a pedir ambos. Otra comprueba el texto del nuevo botón de imagen.

---

## Resumen de pruebas

| Lado | Comando | Resultado |
|---|---|---|
| Backend | `python manage.py test` | **94 pruebas OK**: 74 del catálogo (25 modelos y comando, 21 serializadores, 28 API) y 20 del quiz |
| Frontend | `npm test` | **124 pruebas OK** en 16 archivos: 96 del Lab 13 y 28 del Lab 12 |
| Frontend | `npm run lint` | Sin errores |
| Frontend | `npm run build` | Correcto |
