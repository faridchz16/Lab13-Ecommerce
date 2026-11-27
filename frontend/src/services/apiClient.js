import axios from 'axios';
import { API_BASE_URL, API_TIMEOUT_MS, API_TOKEN } from './config.js';

/**
 * Shared Axios instance. Every request of the app goes through it, so the
 * base URL, timeout and authentication header are configured only once.
 */
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT_MS,
  // No fixed Content-Type: Axios sends objects as JSON and lets the browser
  // set multipart/form-data (with its boundary) for FormData. A fixed JSON
  // type would make Axios serialize FormData to JSON and drop the image.
  headers: { Accept: 'application/json' },
});

// DRF TokenAuthentication expects: "Authorization: Token <key>".
apiClient.interceptors.request.use((config) => {
  if (API_TOKEN) {
    config.headers.Authorization = `Token ${API_TOKEN}`;
  }
  return config;
});

export default apiClient;
