import './CategoryFilter.css';

/**
 * Category buttons for the catalog: "Todas" plus one per category, each with
 * its number of products. The categories always come from the API.
 * selectedSlug is '' for "Todas"; onSelect receives a slug or ''.
 */
function CategoryFilter({ categories, selectedSlug, onSelect, error, onRetry, disabled = false }) {
  if (error) {
    return (
      <div className="category-filter category-filter--error" role="alert">
        <span>No se pudieron cargar las categorías: {error.title.toLowerCase()}.</span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          Reintentar
        </button>
      </div>
    );
  }

  // While reloading (e.g. after a delete) the previous buttons stay visible.
  if (!categories) {
    return (
      <div className="category-filter" aria-busy="true">
        <span className="category-filter__loading">Cargando categorías…</span>
      </div>
    );
  }

  const total = categories.reduce((sum, category) => sum + category.product_count, 0);
  const options = [{ slug: '', name: 'Todas', product_count: total }, ...categories];

  return (
    <nav className="category-filter" aria-label="Filtrar por categoría">
      <ul>
        {options.map((option) => {
          const isSelected = option.slug === selectedSlug;
          const count = option.product_count;
          return (
            <li key={option.slug || 'all'}>
              <button
                type="button"
                className={`category-filter__option${isSelected ? ' category-filter__option--selected' : ''}`}
                aria-pressed={isSelected}
                aria-label={`${option.name}, ${count} ${count === 1 ? 'producto' : 'productos'}`}
                disabled={disabled}
                onClick={() => !isSelected && onSelect(option.slug)}
              >
                <span>{option.name}</span>
                <span className="category-filter__count" aria-hidden="true">
                  {count}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default CategoryFilter;
