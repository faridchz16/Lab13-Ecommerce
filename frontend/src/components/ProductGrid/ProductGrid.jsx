import ProductCard from '../ProductCard/ProductCard.jsx';
import './ProductGrid.css';

/** Responsive grid of product cards. Dims while a refresh is in flight. */
function ProductGrid({ products, isRefreshing = false }) {
  return (
    <ul
      className={`product-grid${isRefreshing ? ' product-grid--refreshing' : ''}`}
      aria-label="Productos"
      aria-busy={isRefreshing}
    >
      {products.map((product) => (
        <li key={product.id}>
          <ProductCard product={product} />
        </li>
      ))}
    </ul>
  );
}

export default ProductGrid;
