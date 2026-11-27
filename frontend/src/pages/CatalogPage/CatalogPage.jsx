import { useSearchParams } from 'react-router-dom';
import ErrorMessage from '../../components/ErrorMessage/ErrorMessage.jsx';
import Pagination from '../../components/Pagination/Pagination.jsx';
import ProductGrid from '../../components/ProductGrid/ProductGrid.jsx';
import ProductGridSkeleton from '../../components/ProductGridSkeleton/ProductGridSkeleton.jsx';
import { useProducts } from '../../hooks/useProducts.js';
import './CatalogPage.css';

// Must match CatalogPagination.page_size in backend/catalog/pagination.py.
const PAGE_SIZE = 12;

function CatalogPage() {
  // The page lives in the URL, so a reload or a shared link keeps the view.
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const { data, isLoading, error, reload } = useProducts({ page });

  const goToPage = (nextPage) => {
    setSearchParams(nextPage > 1 ? { page: String(nextPage) } : {});
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  };

  return (
    <section className="catalog-page">
      <header className="catalog-page__header">
        <div>
          <h1>Catálogo</h1>
          <p>Productos de la tienda obtenidos desde la API de Django (GET /api/products/).</p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={reload} disabled={isLoading}>
          ↻ Actualizar
        </button>
      </header>

      {renderContent()}
    </section>
  );

  function renderContent() {
    // 1) Error: takes priority, the user must know the request failed.
    if (error) {
      return <ErrorMessage error={error} onRetry={reload} />;
    }
    // 2) Loading: nothing to show yet.
    if (isLoading && !data) {
      return <ProductGridSkeleton cards={8} />;
    }
    // 3) Data: empty or with products.
    if (data.results.length === 0) {
      return (
        <div className="catalog-page__empty card">
          <h2>Todavía no hay productos en el catálogo</h2>
          <p>Cuando se registren productos aparecerán aquí.</p>
        </div>
      );
    }
    return (
      <>
        <ProductGrid products={data.results} isRefreshing={isLoading} />
        <Pagination
          page={page}
          count={data.count}
          pageSize={PAGE_SIZE}
          hasPrevious={Boolean(data.previous)}
          hasNext={Boolean(data.next)}
          onChange={goToPage}
          disabled={isLoading}
          itemLabel="producto(s)"
        />
      </>
    );
  }
}

export default CatalogPage;
