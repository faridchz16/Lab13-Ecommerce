import { useCallback, useEffect, useState } from 'react';
import { parseApiError } from '../services/errors.js';
import { productService } from '../services/productService.js';

/**
 * Loads one product by id (used by the edit form). Without an id nothing is
 * requested and the hook reports { product: null, isLoading: false }.
 */
export function useProduct(id) {
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState({ key: null, product: null, error: null });

  const requestKey = id ? JSON.stringify([id, reloadKey]) : null;
  const isLoading = Boolean(requestKey) && result.key !== requestKey;

  useEffect(() => {
    if (!requestKey) {
      return undefined;
    }
    const controller = new AbortController();

    productService
      .get(id, { signal: controller.signal })
      .then((product) => setResult({ key: requestKey, product, error: null }))
      .catch((err) => {
        const parsed = parseApiError(err);
        if (parsed) {
          setResult({ key: requestKey, product: null, error: parsed });
        }
      });

    return () => controller.abort();
  }, [id, requestKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  return {
    product: isLoading ? null : result.product,
    isLoading,
    error: isLoading ? null : result.error,
    reload,
  };
}
