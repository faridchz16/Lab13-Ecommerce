import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ProductCard from './ProductCard.jsx';

const baseProduct = {
  id: 4,
  name: 'Teclado Mecánico',
  description: 'Switches rojos',
  price: '249.00',
  stock: 15,
  image: 'http://127.0.0.1:8000/media/products/teclado-mecanico.png',
  category: { id: 2, name: 'Accesorios', slug: 'accesorios', description: '', product_count: 3 },
};

const renderCard = (overrides = {}) => render(<ProductCard product={{ ...baseProduct, ...overrides }} />);

describe('ProductCard', () => {
  it('shows image, name, category and price in soles', () => {
    renderCard();

    expect(screen.getByRole('article', { name: 'Teclado Mecánico' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Teclado Mecánico' })).toHaveAttribute('src', baseProduct.image);
    expect(screen.getByText('Accesorios')).toBeInTheDocument();
    expect(screen.getByText(/^S\/\s249\.00$/)).toBeInTheDocument();
  });

  it.each([
    [15, '15 unidades disponibles'],
    [3, 'Últimas 3 unidades'],
    [1, 'Últimas 1 unidad'],
    [0, 'Agotado'],
  ])('describes a stock of %i as "%s"', (stock, text) => {
    renderCard({ stock });
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('shows a placeholder when the product has no image', () => {
    renderCard({ image: null });
    expect(screen.getByRole('img', { name: 'Teclado Mecánico (sin imagen)' })).toHaveTextContent('T');
  });
});
