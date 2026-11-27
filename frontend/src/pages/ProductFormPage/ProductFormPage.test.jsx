import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../../services/apiClient.js';
import ProductFormPage from './ProductFormPage.jsx';

// The real services run on top of a mocked apiClient, so these tests also
// prove what goes over the wire (FormData with the image).
vi.mock('../../services/apiClient.js', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

const CATEGORIES = [
  { id: 7, name: 'Cámaras', slug: 'camaras', description: '', product_count: 4 },
  { id: 9, name: 'Drones', slug: 'drones', description: '', product_count: 0 },
];
const categoriesResponse = (results = CATEGORIES) => ({
  data: { count: results.length, next: null, previous: null, results },
});
const pngFile = (name = 'camara.png') => new File(['png-bytes'], name, { type: 'image/png' });

function CatalogStub() {
  const location = useLocation();
  return <p>Catálogo: {location.state?.notice?.text}</p>;
}

const renderForm = () =>
  render(
    <MemoryRouter initialEntries={['/catalogo/nuevo']}>
      <Routes>
        <Route path="/catalogo/nuevo" element={<ProductFormPage />} />
        <Route path="/catalogo" element={<CatalogStub />} />
      </Routes>
    </MemoryRouter>,
  );

const categorySelect = () => screen.getByLabelText('Categoría *');
const submitButton = () => screen.getByRole('button', { name: /Guardar producto|Guardando/ });

async function fillValidForm(user) {
  await screen.findByRole('option', { name: 'Cámaras' });
  await user.selectOptions(categorySelect(), 'Cámaras');
  await user.type(screen.getByLabelText('Nombre *'), 'Cámara Deportiva');
  await user.type(screen.getByLabelText('Descripción'), 'Sumergible 4K');
  await user.type(screen.getByLabelText('Precio (S/) *'), '249.90');
  await user.type(screen.getByLabelText('Existencias *'), '5');
}

describe('ProductFormPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    apiClient.get.mockResolvedValue(categoriesResponse());
    // jsdom does not implement object URLs.
    URL.createObjectURL = vi.fn(() => 'blob:preview-1');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    delete URL.createObjectURL;
    delete URL.revokeObjectURL;
  });

  it('fills the category list from the API', async () => {
    renderForm();

    expect(within(categorySelect()).getByRole('option', { name: 'Cargando categorías…' })).toBeInTheDocument();
    expect(categorySelect()).toBeDisabled();

    expect(await screen.findByRole('option', { name: 'Cámaras' })).toHaveValue('7');
    expect(screen.getByRole('option', { name: 'Drones' })).toHaveValue('9');
    expect(categorySelect()).toBeEnabled();
    expect(apiClient.get).toHaveBeenCalledWith('/categories/', expect.objectContaining({ params: { page: 1, page_size: 48 } }));
  });

  it('shows a preview of the chosen image', async () => {
    const user = userEvent.setup();
    renderForm();

    expect(screen.getByText('Sin imagen')).toBeInTheDocument();
    expect(screen.getByText('Elegir imagen')).toHaveAttribute('for', 'image');
    await user.upload(screen.getByLabelText('Imagen'), pngFile());

    expect(screen.getByText('Cambiar imagen')).toBeInTheDocument();

    expect(screen.getByRole('img', { name: 'Vista previa de la imagen' })).toHaveAttribute('src', 'blob:preview-1');
    expect(screen.getByText(/camara\.png/)).toBeInTheDocument();
  });

  it('removes the image and frees its preview URL', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.upload(screen.getByLabelText('Imagen'), pngFile());

    await user.click(screen.getByRole('button', { name: 'Quitar imagen' }));

    expect(screen.queryByRole('img', { name: 'Vista previa de la imagen' })).not.toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview-1');
  });

  it('frees the preview URL when leaving the page', async () => {
    const user = userEvent.setup();
    const { unmount } = renderForm();
    await user.upload(screen.getByLabelText('Imagen'), pngFile());

    unmount();

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview-1');
  });

  it('rejects a file that is not an image before sending it', async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderForm();

    await user.upload(screen.getByLabelText('Imagen'), new File(['hola'], 'notas.txt', { type: 'text/plain' }));

    expect(screen.getByText(/El archivo debe ser una imagen/)).toBeInTheDocument();
    expect(screen.getByLabelText('Imagen')).toHaveAttribute('aria-invalid', 'true');
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('sends FormData with the image through productService and goes back to the catalog', async () => {
    const user = userEvent.setup();
    apiClient.post.mockResolvedValue({ data: { id: 31, name: 'Cámara Deportiva' } });
    renderForm();

    await fillValidForm(user);
    await user.upload(screen.getByLabelText('Imagen'), pngFile());
    await user.click(submitButton());

    expect(await screen.findByText('Catálogo: Se creó el producto “Cámara Deportiva” (#31).')).toBeInTheDocument();
    expect(apiClient.post).toHaveBeenCalledTimes(1);
    const [url, body] = apiClient.post.mock.calls[0];
    expect(url).toBe('/products/');
    expect(body).toBeInstanceOf(FormData);
    expect(Object.fromEntries([...body.entries()].filter(([key]) => key !== 'image'))).toEqual({
      category_id: '7',
      name: 'Cámara Deportiva',
      description: 'Sumergible 4K',
      price: '249.90',
      stock: '5',
    });
    expect(body.get('image')).toBeInstanceOf(File);
    expect(body.get('image').name).toBe('camara.png');
  });

  it('sends JSON when no image is chosen', async () => {
    const user = userEvent.setup();
    apiClient.post.mockResolvedValue({ data: { id: 32, name: 'Cámara Deportiva' } });
    renderForm();

    await fillValidForm(user);
    await user.click(submitButton());

    await screen.findByText(/Se creó el producto/);
    expect(apiClient.post).toHaveBeenCalledWith('/products/', {
      category_id: '7',
      name: 'Cámara Deportiva',
      description: 'Sumergible 4K',
      price: '249.90',
      stock: '5',
    });
  });

  it('disables the button and the fields while sending', async () => {
    const user = userEvent.setup();
    let resolveRequest;
    apiClient.post.mockReturnValue(new Promise((resolve) => (resolveRequest = resolve)));
    renderForm();
    await fillValidForm(user);

    await user.click(submitButton());

    expect(submitButton()).toBeDisabled();
    expect(submitButton()).toHaveTextContent('Guardando…');
    expect(screen.getByLabelText('Nombre *')).toBeDisabled();
    expect(categorySelect()).toBeDisabled();
    await user.click(submitButton());
    expect(apiClient.post).toHaveBeenCalledTimes(1);

    resolveRequest({ data: { id: 1, name: 'Cámara Deportiva' } });
    expect(await screen.findByText(/Se creó el producto/)).toBeInTheDocument();
  });

  it('shows the API validation errors under each field', async () => {
    const user = userEvent.setup();
    apiClient.post.mockRejectedValue({
      response: {
        status: 400,
        data: {
          category_id: ['La categoría es obligatoria.'],
          name: ['Este campo no puede estar en blanco.'],
          price: ['El precio no puede ser negativo.'],
          stock: ['El stock no puede ser negativo.'],
          image: ['Suba una imagen válida.'],
        },
      },
    });
    renderForm();
    await screen.findByRole('option', { name: 'Cámaras' });

    await user.click(submitButton());

    expect(await screen.findByText('La categoría es obligatoria.')).toBeInTheDocument();
    const expectations = [
      ['Categoría *', 'La categoría es obligatoria.'],
      ['Nombre *', 'Este campo no puede estar en blanco.'],
      ['Precio (S/) *', 'El precio no puede ser negativo.'],
      ['Existencias *', 'El stock no puede ser negativo.'],
      ['Imagen', 'Suba una imagen válida.'],
    ];
    for (const [label, message] of expectations) {
      const field = screen.getByLabelText(label);
      expect(field).toHaveAttribute('aria-invalid', 'true');
      expect(field).toHaveAccessibleDescription(expect.stringContaining(message));
    }
    expect(screen.getByLabelText('Descripción')).toHaveAttribute('aria-invalid', 'false');
    expect(screen.getByRole('alert')).toHaveTextContent('Revisa los datos del formulario');
    expect(submitButton()).toBeEnabled();
  });

  it('does not send an empty category id', async () => {
    const user = userEvent.setup();
    apiClient.post.mockRejectedValue({ response: { status: 400, data: { category_id: ['La categoría es obligatoria.'] } } });
    renderForm();
    await screen.findByRole('option', { name: 'Cámaras' });

    await user.type(screen.getByLabelText('Nombre *'), 'Sin categoría');
    await user.click(submitButton());

    await screen.findByText('La categoría es obligatoria.');
    expect(apiClient.post.mock.calls[0][1]).not.toHaveProperty('category_id');
  });

  it('explains errors that are not validation errors', async () => {
    const user = userEvent.setup();
    apiClient.post.mockRejectedValue({ response: { status: 401, data: { detail: 'Las credenciales de autenticación no se proveyeron.' } } });
    renderForm();
    await fillValidForm(user);

    await user.click(submitButton());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No tienes permiso para esta operación');
    expect(alert).toHaveTextContent('HTTP 401');
    expect(screen.getByLabelText('Nombre *')).toHaveValue('Cámara Deportiva');
  });

  it('lets the user retry when the categories cannot be loaded', async () => {
    const user = userEvent.setup();
    apiClient.get.mockRejectedValueOnce({ code: 'ERR_NETWORK' });
    renderForm();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No se pudieron cargar las categorías');
    expect(categorySelect()).toBeDisabled();

    await user.click(within(alert).getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('option', { name: 'Cámaras' })).toBeInTheDocument();
    await waitFor(() => expect(categorySelect()).toBeEnabled());
  });

  it('cancels back to the catalog', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByRole('link', { name: 'Cancelar' }));

    expect(screen.getByText(/^Catálogo:/)).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();
  });
});
