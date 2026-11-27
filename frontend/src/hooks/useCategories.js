import { useCallback, useEffect, useState } from 'react';
import { categoryService } from '../services/categoryService.js';
import { parseApiError } from '../services/errors.js';

/**
 * Loads every category of the catalog (with product_count) for the filter.
 * Exposes { categories, isLoading, error, reload }.
 */
export function useCategories() {
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState({ key: null, categories: null, error: null });

  // Same derived-loading pattern as useProducts: no setState inside the effect body.
  const isLoading = result.key !== reloadKey;

  useEffect(() => {
    const controller = new AbortController();

    categoryService
      .listAll({ signal: controller.signal })
      .then((categories) => setResult({ key: reloadKey, categories, error: null }))
      .catch((err) => {
        const parsed = parseApiError(err);
        if (parsed) {
          setResult({ key: reloadKey, categories: null, error: parsed });
        }
      });

    return () => controller.abort();
  }, [reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  return {
    categories: result.categories,
    isLoading,
    error: isLoading ? null : result.error,
    reload,
  };
}
