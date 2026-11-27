import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ErrorMessage from '../../components/ErrorMessage/ErrorMessage.jsx';
import { useCategories } from '../../hooks/useCategories.js';
import { useProduct } from '../../hooks/useProduct.js';
import { parseApiError } from '../../services/errors.js';
import { productService } from '../../services/productService.js';
import './ProductFormPage.css';

const EMPTY_FORM = { category_id: '', name: '', description: '', price: '', stock: '' };
const ACCEPTED_IMAGES = 'image/png,image/jpeg,image/webp,image/gif';

/**
 * /catalogo/nuevo creates a product; /catalogo/:id/editar loads it with
 * productService.get and saves it with update. Both use the same form.
 */
function ProductFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { product, isLoading, error, reload } = useProduct(id);

  return (
    <section className="product-form-page">
      <header className="product-form-page__header">
        <h1>{isEdit ? 'Editar producto' : 'Nuevo producto'}</h1>
        <p>
          {isEdit
            ? `Envía un PATCH /api/products/${id}/ con los cambios (multipart/form-data si cambia la imagen).`
            : 'Envía un POST /api/products/ (multipart/form-data si lleva imagen). La API valida los datos.'}
        </p>
      </header>

      {isEdit && error && (
        <>
          <ErrorMessage error={error} onRetry={reload} />
          <p className="product-form-page__back">
            <Link to="/catalogo">← Volver al catálogo</Link>
          </p>
        </>
      )}
      {isEdit && isLoading && (
        <div className="product-form card product-form-page__loading" role="status" aria-busy="true">
          Cargando producto…
        </div>
      )}
      {/* key: the form state starts from the loaded product (no effect needed). */}
      {(!isEdit || product) && <ProductForm key={product?.id ?? 'new'} product={product} />}
    </section>
  );
}

/** Values of the controlled inputs. Numbers are kept as strings while typing. */
function toFormValues(product) {
  if (!product) {
    return EMPTY_FORM;
  }
  return {
    category_id: product.category ? String(product.category.id) : '',
    name: product.name,
    description: product.description ?? '',
    price: String(product.price),
    stock: String(product.stock),
  };
}

function ProductForm({ product }) {
  const navigate = useNavigate();
  const categoriesState = useCategories();
  const { categories } = categoriesState;
  const isEdit = Boolean(product);

  // Controlled inputs: React state is the single source of truth.
  const [form, setForm] = useState(() => toFormValues(product));
  // The chosen file and its local preview URL (blob:...).
  const [image, setImage] = useState({ file: null, previewUrl: null, error: null });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  // Free the last preview URL when the page unmounts.
  const previewUrlRef = useRef(null);
  useEffect(() => () => revokePreview(previewUrlRef.current), []);

  const fieldErrors = { ...(error?.fieldErrors ?? {}) };
  if (image.error) {
    fieldErrors.image = image.error;
  }

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const replaceImage = (file, imageError = null) => {
    revokePreview(previewUrlRef.current);
    const previewUrl = file ? URL.createObjectURL(file) : null;
    previewUrlRef.current = previewUrl;
    setImage({ file, previewUrl, error: imageError });
  };

  const handleImageChange = (event) => {
    const file = event.target.files?.[0] ?? null;
    if (file && !file.type.startsWith('image/')) {
      // Quick feedback; the API validates the file again with Pillow.
      replaceImage(null, 'El archivo debe ser una imagen (PNG, JPG, WEBP o GIF).');
      event.target.value = '';
      return;
    }
    replaceImage(file);
  };

  const removeImage = () => {
    replaceImage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault(); // stop the browser's own form submission
    if (isSubmitting) {
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      // Validation is left to the API: its 400 messages are shown under each
      // field. With an image the service sends multipart/form-data.
      const payload = {
        ...form,
        // Omitted when empty so the API answers "La categoría es obligatoria."
        category_id: form.category_id || undefined,
        // Editing: without a new file the current image is kept (PATCH).
        image: image.file ?? undefined,
      };
      const saved = isEdit
        ? await productService.update(product.id, payload)
        : await productService.create(payload);
      const text = isEdit
        ? `Se actualizó el producto “${saved.name}” (#${saved.id}).`
        : `Se creó el producto “${saved.name}” (#${saved.id}).`;
      navigate('/catalogo', { state: { notice: { type: 'success', text } } });
    } catch (err) {
      setError(parseApiError(err));
      setIsSubmitting(false);
    }
  };

  const describedBy = (field, hint) =>
    [fieldErrors[field] ? `${field}-error` : null, hint].filter(Boolean).join(' ') || undefined;

  const fieldClass = (field) => `product-form__field${fieldErrors[field] ? ' product-form__field--invalid' : ''}`;

  const fieldError = (field) =>
    fieldErrors[field] && (
      <p id={`${field}-error`} className="product-form__error">
        {fieldErrors[field]}
      </p>
    );

  // New file > current image of the product > nothing.
  const previewUrl = image.previewUrl ?? product?.image ?? null;

  return (
    <>
      {error && error.kind !== 'validation' && <ErrorMessage error={error} />}

      <form className="product-form card" onSubmit={handleSubmit} noValidate aria-busy={isSubmitting}>
        {error?.kind === 'validation' && (
          <div className="product-form__summary" role="alert">
            <strong>{error.title}.</strong> {error.message}
          </div>
        )}

        <div className={fieldClass('category_id')}>
          <label htmlFor="category_id">Categoría *</label>
          <select
            id="category_id"
            name="category_id"
            value={form.category_id}
            onChange={handleChange}
            aria-invalid={Boolean(fieldErrors.category_id)}
            aria-describedby={describedBy('category_id')}
            disabled={isSubmitting || !categories}
          >
            {/* When editing there is always a category: the empty option cannot be chosen. */}
            <option value="" disabled={isEdit}>
              {categoriesState.isLoading ? 'Cargando categorías…' : 'Selecciona una categoría'}
            </option>
            {categories?.map((category) => (
              <option key={category.id} value={String(category.id)}>
                {category.name}
              </option>
            ))}
          </select>
          {categoriesState.error && (
            <div className="product-form__inline-alert" role="alert">
              <span>No se pudieron cargar las categorías: {categoriesState.error.title.toLowerCase()}.</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={categoriesState.reload}>
                Reintentar
              </button>
            </div>
          )}
          {categories?.length === 0 && (
            <p className="product-form__hint">No hay categorías. Créalas primero en el panel de administración.</p>
          )}
          {fieldError('category_id')}
        </div>

        <div className={fieldClass('name')}>
          <label htmlFor="name">Nombre *</label>
          <input
            id="name"
            name="name"
            type="text"
            value={form.name}
            onChange={handleChange}
            placeholder="Ej.: Teclado mecánico"
            maxLength={200}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={describedBy('name')}
            disabled={isSubmitting}
          />
          {fieldError('name')}
        </div>

        <div className={fieldClass('description')}>
          <label htmlFor="description">Descripción</label>
          <textarea
            id="description"
            name="description"
            rows={4}
            value={form.description}
            onChange={handleChange}
            placeholder="Características principales del producto"
            aria-invalid={Boolean(fieldErrors.description)}
            aria-describedby={describedBy('description')}
            disabled={isSubmitting}
          />
          {fieldError('description')}
        </div>

        <div className="product-form__row">
          <div className={fieldClass('price')}>
            <label htmlFor="price">Precio (S/) *</label>
            <input
              id="price"
              name="price"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={form.price}
              onChange={handleChange}
              placeholder="0.00"
              aria-invalid={Boolean(fieldErrors.price)}
              aria-describedby={describedBy('price')}
              disabled={isSubmitting}
            />
            {fieldError('price')}
          </div>

          <div className={fieldClass('stock')}>
            <label htmlFor="stock">Existencias *</label>
            <input
              id="stock"
              name="stock"
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              value={form.stock}
              onChange={handleChange}
              placeholder="0"
              aria-invalid={Boolean(fieldErrors.stock)}
              aria-describedby={describedBy('stock')}
              disabled={isSubmitting}
            />
            {fieldError('stock')}
          </div>
        </div>

        <div className={fieldClass('image')}>
          <label htmlFor="image">Imagen</label>
          <div className="product-form__image">
            <div className="product-form__preview">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={image.file ? 'Vista previa de la imagen' : 'Imagen actual del producto'}
                />
              ) : (
                <span>Sin imagen</span>
              )}
            </div>
            <div className="product-form__image-controls">
              <input
                ref={fileInputRef}
                id="image"
                name="image"
                type="file"
                className="product-form__file-input"
                accept={ACCEPTED_IMAGES}
                onChange={handleImageChange}
                aria-invalid={Boolean(fieldErrors.image)}
                aria-describedby={describedBy('image', 'image-hint')}
                disabled={isSubmitting}
              />
              {/* The native button text depends on the browser language
                  ("Choose File"); this label opens the same input in Spanish. */}
              <label
                htmlFor="image"
                className={`btn btn-secondary btn-sm product-form__file-button${isSubmitting ? ' product-form__file-button--disabled' : ''}`}
                aria-hidden="true"
              >
                {previewUrl ? 'Cambiar imagen' : 'Elegir imagen'}
              </label>
              <p id="image-hint" className="product-form__hint">
                {imageHint(image.file, product)}
              </p>
              {image.file && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={removeImage} disabled={isSubmitting}>
                  {product?.image ? 'Mantener la imagen actual' : 'Quitar imagen'}
                </button>
              )}
            </div>
          </div>
          {fieldError('image')}
        </div>

        <div className="product-form__actions">
          <Link className="btn btn-secondary" to="/catalogo">
            Cancelar
          </Link>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            {isSubmitting ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Guardar producto'}
          </button>
        </div>
      </form>
    </>
  );
}

function imageHint(file, product) {
  if (file) {
    return `${file.name} · ${formatSize(file.size)}`;
  }
  if (product?.image) {
    return 'Imagen actual. Elige otro archivo solo si quieres cambiarla.';
  }
  return 'PNG, JPG, WEBP o GIF. Opcional.';
}

function revokePreview(url) {
  if (url) {
    URL.revokeObjectURL(url);
  }
}

function formatSize(bytes) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default ProductFormPage;
