import { useCallback, useEffect, useState } from 'react';
import { parseApiError } from '../services/errors.js';
import { productService } from '../services/productService.js';

/**
 * Loads a page of products from the catalog and exposes the three states of
 * the request: isLoading (loading), data (success) and error (failure).
 */
export function useProducts({ page = 1, search = '', category = '' } = {}) {
  const [reloadKey, setReloadKey] = useState(0);
  // Outcome of the last finished request, tagged with the key it answered.
  const [result, setResult] = useState({ key: null, data: null, error: null });

  // Loading is derived instead of set inside the effect: while the last
  // finished request does not match the current params, a new one is pending.
  const requestKey = JSON.stringify([page, search, category, reloadKey]);
  const isLoading = result.key !== requestKey;

  useEffect(() => {
    // Aborting on cleanup cancels the HTTP request when the page unmounts or
    // the params change, so an old answer never overwrites a newer one.
    const controller = new AbortController();

    productService
      .list({ page, search, category, signal: controller.signal })
      .then((payload) => setResult({ key: requestKey, data: payload, error: null }))
      .catch((err) => {
        // parseApiError returns null for cancelled requests: nothing to show.
        const parsed = parseApiError(err);
        if (parsed) {
          setResult({ key: requestKey, data: null, error: parsed });
        }
      });

    return () => controller.abort();
  }, [page, search, category, requestKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  // Previous data stays visible while refreshing; a stale error does not.
  return { data: result.data, isLoading, error: isLoading ? null : result.error, reload };
}
