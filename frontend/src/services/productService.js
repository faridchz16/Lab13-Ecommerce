import apiClient from './apiClient.js';
import { cleanParams, toRequestBody } from './requestUtils.js';

const PRODUCTS_PATH = '/products/';
const productPath = (id) => `${PRODUCTS_PATH}${id}/`;

/**
 * Product endpoints of the catalog API. Write payloads use the API field
 * names: { category_id, name, description, price, stock, image }. When
 * "image" is a File the request goes as multipart/form-data.
 */
export const productService = {
  /**
   * GET /api/products/?page=&search=&category=&page_size=
   * Returns the DRF paginated envelope: { count, next, previous, results }.
   */
  async list({ page = 1, search, category, pageSize, signal } = {}) {
    const params = cleanParams({ page, search, category, page_size: pageSize });
    const response = await apiClient.get(PRODUCTS_PATH, { params, signal });
    return response.data;
  },

  /** GET /api/products/:id/ with the category nested. */
  async get(id, { signal } = {}) {
    const response = await apiClient.get(productPath(id), { signal });
    return response.data;
  },

  /** POST /api/products/. Returns the created product. */
  async create(product) {
    const response = await apiClient.post(PRODUCTS_PATH, toRequestBody(product));
    return response.data;
  },

  /** PATCH /api/products/:id/ with only the fields to change. */
  async update(id, changes) {
    const response = await apiClient.patch(productPath(id), toRequestBody(changes));
    return response.data;
  },

  /** DELETE /api/products/:id/ (204 No Content). */
  async remove(id) {
    await apiClient.delete(productPath(id));
  },
};

export default productService;
