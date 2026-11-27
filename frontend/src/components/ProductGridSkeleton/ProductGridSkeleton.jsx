import '../ProductGrid/ProductGrid.css';
import './ProductGridSkeleton.css';

/** Loading state of the catalog: placeholder cards with the grid layout. */
function ProductGridSkeleton({ cards = 8 }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite">
      <span className="product-grid-skeleton__label">Cargando productos…</span>
      <div className="product-grid" aria-hidden="true">
        {Array.from({ length: cards }, (_, index) => (
          <div className="product-grid-skeleton__card card" key={index}>
            <div className="product-grid-skeleton__block product-grid-skeleton__media" />
            <div className="product-grid-skeleton__body">
              <div className="product-grid-skeleton__block" style={{ width: '35%' }} />
              <div className="product-grid-skeleton__block" style={{ width: `${60 + (index % 3) * 10}%` }} />
              <div className="product-grid-skeleton__block" style={{ width: '45%', height: 20 }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default ProductGridSkeleton;
