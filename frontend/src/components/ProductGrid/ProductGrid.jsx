import ProductCard from '../ProductCard/ProductCard.jsx';
import './ProductGrid.css';

/**
 * Responsive grid of product cards. Dims while a refresh is in flight.
 * With onDelete each card gets Editar / Eliminar; deleteErrors maps id -> error.
 */
function ProductGrid({ products, isRefreshing = false, onDelete, deletingId = null, deleteErrors = {} }) {
  return (
    <ul
      className={`product-grid${isRefreshing ? ' product-grid--refreshing' : ''}`}
      aria-label="Productos"
      aria-busy={isRefreshing}
    >
      {products.map((product) => (
        <li key={product.id}>
          <ProductCard
            product={product}
            editPath={onDelete ? `/catalogo/${product.id}/editar` : undefined}
            onDelete={onDelete}
            isDeleting={deletingId === product.id}
            deleteError={deleteErrors[product.id] ?? null}
          />
        </li>
      ))}
    </ul>
  );
}

export default ProductGrid;
