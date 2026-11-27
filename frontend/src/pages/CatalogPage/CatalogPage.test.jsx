import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.jsx';
import { productService } from '../../services/productService.js';
import CatalogPage from './CatalogPage.jsx';

vi.mock('../../services/productService.js', () => ({
  productService: { list: vi.fn() },
}));

const audio = { id: 3, name: 'Audio', slug: 'audio', description: '', product_count: 2 };
const product = (id, name, overrides = {}) => ({
  id,
  name,
  description: '',
  price: '399.00',
  stock: 12,
  image: `http://127.0.0.1:8000/media/products/${id}.png`,
  created_at: '2026-11-26T10:00:00Z',
  category: audio,
  ...overrides,
});
const pageOf = (results, { count = results.length, next = null, previous = null } = {}) => ({
  count,
  next,
  previous,
  results,
});

// Never settles: keeps the page in its loading state.
const pending = () => new Promise(() => {});

const renderPage = (entry = '/catalogo') =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <CatalogPage />
    </MemoryRouter>,
  );

describe('CatalogPage', () => {
  beforeEach(() => vi.resetAllMocks());

  it('shows the skeleton while the products load', () => {
    productService.list.mockReturnValue(pending());
    renderPage();

    expect(screen.getByRole('status')).toHaveTextContent('Cargando productos…');
    expect(screen.queryByRole('list', { name: 'Productos' })).not.toBeInTheDocument();
  });

  it('renders a card per product with its nested category, price and stock', async () => {
    productService.list.mockResolvedValue(
      pageOf([
        product(1, 'Audífonos Bluetooth', { price: '1399.90' }),
        product(2, 'Micrófono USB', { stock: 0, image: null }),
      ]),
    );
    renderPage();

    const grid = await screen.findByRole('list', { name: 'Productos' });
    expect(screen.queryByText('Cargando productos…')).not.toBeInTheDocument();

    const cards = within(grid).getAllByRole('article');
    expect(cards).toHaveLength(2);

    const first = within(grid).getByRole('article', { name: 'Audífonos Bluetooth' });
    expect(within(first).getByRole('img', { name: 'Audífonos Bluetooth' })).toHaveAttribute(
      'src',
      'http://127.0.0.1:8000/media/products/1.png',
    );
    expect(within(first).getByText('Audio')).toBeInTheDocument();
    expect(within(first).getByText(/S\/\s1,399\.90/)).toBeInTheDocument();
    expect(within(first).getByText('12 unidades disponibles')).toBeInTheDocument();

    const second = within(grid).getByRole('article', { name: 'Micrófono USB' });
    expect(within(second).getByText('Agotado')).toBeInTheDocument();
  });

  it('asks the service for the page in the URL and cancels on unmount', async () => {
    productService.list.mockReturnValue(pending());
    const { unmount } = renderPage('/catalogo?page=2');

    expect(productService.list).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }));
    const { signal } = productService.list.mock.calls.at(-1)[0];
    expect(signal.aborted).toBe(false);

    unmount();
    expect(signal.aborted).toBe(true);
  });

  it('moves to the next page with the pagination', async () => {
    productService.list.mockResolvedValueOnce(
      pageOf([product(1, 'Parlante')], { count: 13, next: 'http://api/?page=2' }),
    );
    productService.list.mockResolvedValueOnce(
      pageOf([product(13, 'Micrófono USB')], { count: 13, previous: 'http://api/' }),
    );
    renderPage();

    await screen.findByText('Parlante');
    expect(screen.getByText(/13 producto\(s\)/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Siguiente/ }));

    expect(await screen.findByText('Micrófono USB')).toBeInTheDocument();
    expect(productService.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
  });

  it('explains the error and retries the request', async () => {
    productService.list.mockRejectedValueOnce({ code: 'ERR_NETWORK', message: 'Network Error' });
    productService.list.mockResolvedValueOnce(pageOf([product(5, 'Parlante Portátil')]));
    renderPage();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No se pudo conectar con la API');
    expect(alert).toHaveTextContent('network');

    await userEvent.click(within(alert).getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('Parlante Portátil')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(productService.list).toHaveBeenCalledTimes(2);
  });

  it('shows the HTTP status of a server error', async () => {
    productService.list.mockRejectedValue({ response: { status: 500, data: {} } });
    renderPage();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Error interno del servidor');
    expect(alert).toHaveTextContent('HTTP 500');
  });

  it('shows the empty state when there are no products', async () => {
    productService.list.mockResolvedValue(pageOf([]));
    renderPage();

    expect(await screen.findByText('Todavía no hay productos en el catálogo')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Productos' })).not.toBeInTheDocument();
  });

  it('reloads with the refresh button', async () => {
    productService.list.mockResolvedValueOnce(pageOf([product(1, 'Parlante')]));
    productService.list.mockResolvedValueOnce(pageOf([product(1, 'Parlante'), product(2, 'Micrófono USB')]));
    renderPage();

    await screen.findByText('Parlante');
    await userEvent.click(screen.getByRole('button', { name: /Actualizar/ }));

    expect(await screen.findByText('Micrófono USB')).toBeInTheDocument();
  });
});

describe('Catalog route', () => {
  beforeEach(() => vi.resetAllMocks());

  it('is reachable from the "Catálogo" link in the header', async () => {
    productService.list.mockResolvedValue(pageOf([product(1, 'Parlante')]));
    render(
      <MemoryRouter initialEntries={['/catalogo']}>
        <App />
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: 'Catálogo' });
    expect(link).toHaveAttribute('href', '/catalogo');
    expect(link).toHaveClass('active');
    expect(screen.getByRole('heading', { level: 1, name: 'Catálogo' })).toBeInTheDocument();
    expect(await screen.findByText('Parlante')).toBeInTheDocument();
  });
});
