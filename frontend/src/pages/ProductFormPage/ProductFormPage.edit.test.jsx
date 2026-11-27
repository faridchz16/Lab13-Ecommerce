import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../../services/apiClient.js';
import ProductFormPage from './ProductFormPage.jsx';

// Real services on top of a mocked apiClient: the tests check the requests.
vi.mock('../../services/apiClient.js', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}));

const cameras = { id: 7, name: 'Cámaras', slug: 'camaras', description: '', product_count: 4 };
const drones = { id: 9, name: 'Drones', slug: 'drones', description: '', product_count: 0 };
const PRODUCT = {
  id: 5,
  name: 'Cámara Deportiva',
  description: 'Sumergible 4K',
  price: '249.90',
  stock: 5,
  image: 'http://127.0.0.1:8000/media/products/camara-deportiva.png',
  created_at: '2026-11-26T10:00:00Z',
  category: cameras,
};

// GET /categories/ and GET /products/5/ answered by URL.
function mockGets({ product = PRODUCT, productError = null } = {}) {
  apiClient.get.mockImplementation((url) => {
    if (url === '/categories/') {
      return Promise.resolve({ data: { count: 2, next: null, previous: null, results: [cameras, drones] } });
    }
    if (url === `/products/${PRODUCT.id}/`) {
      return productError ? Promise.reject(productError) : Promise.resolve({ data: product });
    }
    return Promise.reject(new Error(`Unexpected GET ${url}`));
  });
}

function CatalogStub() {
  const location = useLocation();
  return <p>Catálogo: {location.state?.notice?.text}</p>;
}

const renderEdit = (id = PRODUCT.id) =>
  render(
    <MemoryRouter initialEntries={[`/catalogo/${id}/editar`]}>
      <Routes>
        <Route path="/catalogo/:id/editar" element={<ProductFormPage />} />
        <Route path="/catalogo" element={<CatalogStub />} />
      </Routes>
    </MemoryRouter>,
  );

const loadedForm = async () => {
  await screen.findByDisplayValue('Cámara Deportiva');
  await screen.findByRole('option', { name: 'Cámaras' });
};
const saveButton = () => screen.getByRole('button', { name: /Guardar cambios|Guardando/ });

describe('ProductFormPage (edit)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockGets();
    URL.createObjectURL = vi.fn(() => 'blob:new-image');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    delete URL.createObjectURL;
    delete URL.revokeObjectURL;
  });

  it('loads the product with productService.get and fills the form', async () => {
    renderEdit();

    expect(screen.getByRole('heading', { level: 1, name: 'Editar producto' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Cargando producto…');

    await loadedForm();
    expect(apiClient.get).toHaveBeenCalledWith('/products/5/', expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(screen.getByLabelText('Categoría *')).toHaveValue('7');
    expect(screen.getByLabelText('Nombre *')).toHaveValue('Cámara Deportiva');
    expect(screen.getByLabelText('Descripción')).toHaveValue('Sumergible 4K');
    expect(screen.getByLabelText('Precio (S/) *')).toHaveValue(249.9);
    expect(screen.getByLabelText('Existencias *')).toHaveValue(5);
    expect(screen.getByRole('img', { name: 'Imagen actual del producto' })).toHaveAttribute('src', PRODUCT.image);
    expect(screen.getByText(/Imagen actual\. Elige otro archivo/)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Selecciona una categoría' })).toBeDisabled();
  });

  it('saves the changes with update (PATCH) and keeps the image when none is chosen', async () => {
    const user = userEvent.setup();
    apiClient.patch.mockResolvedValue({ data: { ...PRODUCT, name: 'Cámara Deportiva Pro', stock: 2 } });
    renderEdit();
    await loadedForm();

    await user.clear(screen.getByLabelText('Nombre *'));
    await user.type(screen.getByLabelText('Nombre *'), 'Cámara Deportiva Pro');
    await user.clear(screen.getByLabelText('Existencias *'));
    await user.type(screen.getByLabelText('Existencias *'), '2');
    await user.selectOptions(screen.getByLabelText('Categoría *'), 'Drones');
    await user.click(saveButton());

    expect(await screen.findByText('Catálogo: Se actualizó el producto “Cámara Deportiva Pro” (#5).')).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(apiClient.patch).toHaveBeenCalledWith('/products/5/', {
      category_id: '9',
      name: 'Cámara Deportiva Pro',
      description: 'Sumergible 4K',
      price: '249.90',
      stock: '2',
    });
  });

  it('sends FormData when a new image is chosen', async () => {
    const user = userEvent.setup();
    apiClient.patch.mockResolvedValue({ data: PRODUCT });
    renderEdit();
    await loadedForm();

    await user.upload(screen.getByLabelText('Imagen'), new File(['png'], 'nueva.png', { type: 'image/png' }));
    expect(screen.getByRole('img', { name: 'Vista previa de la imagen' })).toHaveAttribute('src', 'blob:new-image');
    await user.click(saveButton());

    await screen.findByText(/Se actualizó el producto/);
    const [url, body] = apiClient.patch.mock.calls[0];
    expect(url).toBe('/products/5/');
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('image').name).toBe('nueva.png');
    expect(body.get('name')).toBe('Cámara Deportiva');
  });

  it('can go back to the current image before saving', async () => {
    const user = userEvent.setup();
    renderEdit();
    await loadedForm();
    await user.upload(screen.getByLabelText('Imagen'), new File(['png'], 'nueva.png', { type: 'image/png' }));

    await user.click(screen.getByRole('button', { name: 'Mantener la imagen actual' }));

    expect(screen.getByRole('img', { name: 'Imagen actual del producto' })).toHaveAttribute('src', PRODUCT.image);
  });

  it('shows the API validation errors under each field', async () => {
    const user = userEvent.setup();
    apiClient.patch.mockRejectedValue({
      response: { status: 400, data: { price: ['El precio no puede ser negativo.'] } },
    });
    renderEdit();
    await loadedForm();

    await user.clear(screen.getByLabelText('Precio (S/) *'));
    await user.type(screen.getByLabelText('Precio (S/) *'), '-1');
    await user.click(saveButton());

    expect(await screen.findByText('El precio no puede ser negativo.')).toBeInTheDocument();
    expect(screen.getByLabelText('Precio (S/) *')).toHaveAttribute('aria-invalid', 'true');
    expect(saveButton()).toBeEnabled();
  });

  it('disables the button while saving', async () => {
    const user = userEvent.setup();
    apiClient.patch.mockReturnValue(new Promise(() => {}));
    renderEdit();
    await loadedForm();

    await user.click(saveButton());

    expect(saveButton()).toBeDisabled();
    expect(saveButton()).toHaveTextContent('Guardando…');
  });

  it('explains a product that does not exist and retries', async () => {
    const user = userEvent.setup();
    mockGets({ productError: { response: { status: 404, data: { detail: 'No encontrado.' } } } });
    renderEdit();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('El recurso ya no existe');
    expect(alert).toHaveTextContent('HTTP 404');
    expect(screen.getByRole('link', { name: '← Volver al catálogo' })).toHaveAttribute('href', '/catalogo');
    expect(screen.queryByLabelText('Nombre *')).not.toBeInTheDocument();

    mockGets();
    await user.click(within(alert).getByRole('button', { name: 'Reintentar' }));

    await loadedForm();
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
});
