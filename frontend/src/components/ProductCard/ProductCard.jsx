import { Link } from 'react-router-dom';
import { formatPrice } from '../../utils/currency.js';
import DeleteButton from '../DeleteButton/DeleteButton.jsx';
import './ProductCard.css';

// At or below this stock the card warns that few units are left.
const LOW_STOCK = 3;

function stockStatus(stock) {
  if (stock <= 0) {
    return { level: 'out', text: 'Agotado' };
  }
  if (stock <= LOW_STOCK) {
    return { level: 'low', text: `Últimas ${stock} ${stock === 1 ? 'unidad' : 'unidades'}` };
  }
  return { level: 'ok', text: `${stock} unidades disponibles` };
}

/**
 * Catalog card: image, nested category, name, price in soles and stock.
 * With editPath / onDelete it also shows the Editar and Eliminar actions;
 * deleteError explains a failed delete inside the card.
 */
function ProductCard({ product, editPath, onDelete, isDeleting = false, deleteError = null }) {
  const { id, name, price, stock, image, category } = product;
  const titleId = `product-${id}-name`;
  const status = stockStatus(stock);

  return (
    <article className="product-card card" aria-labelledby={titleId}>
      <div className="product-card__media">
        {image ? (
          <img src={image} alt={name} loading="lazy" width="600" height="400" />
        ) : (
          <div className="product-card__placeholder" role="img" aria-label={`${name} (sin imagen)`}>
            {name.charAt(0)}
          </div>
        )}
      </div>
      <div className="product-card__body">
        {category && <span className="product-card__category">{category.name}</span>}
        <h2 className="product-card__name" id={titleId}>
          {name}
        </h2>
        <p className="product-card__price">{formatPrice(price)}</p>
        <p className={`product-card__stock product-card__stock--${status.level}`}>{status.text}</p>
        {deleteError && (
          <p className="product-card__error" role="alert">
            <strong>No se pudo eliminar.</strong> {deleteError.title}: {deleteError.message}
          </p>
        )}
        {(editPath || onDelete) && (
          <div className="product-card__actions">
            {editPath && (
              <Link
                className={`btn btn-secondary btn-sm${isDeleting ? ' product-card__link--disabled' : ''}`}
                to={editPath}
                aria-label={`Editar ${name}`}
                aria-disabled={isDeleting || undefined}
                tabIndex={isDeleting ? -1 : undefined}
              >
                Editar
              </Link>
            )}
            {onDelete && <DeleteButton label={name} onConfirm={() => onDelete(product)} isDeleting={isDeleting} />}
          </div>
        )}
      </div>
    </article>
  );
}

export default ProductCard;
