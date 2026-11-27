import apiClient from './apiClient.js';
import { cleanParams } from './requestUtils.js';

const CATEGORIES_PATH = '/categories/';
const categoryPath = (id) => `${CATEGORIES_PATH}${id}/`;

/** Category endpoints of the catalog API: { id, name, slug, description, product_count }. */
export const categoryService = {
  /** GET /api/categories/?page=&search=&page_size= (paginated envelope). */
  async list({ page = 1, search, pageSize, signal } = {}) {
    const params = cleanParams({ page, search, page_size: pageSize });
    const response = await apiClient.get(CATEGORIES_PATH, { params, signal });
    return response.data;
  },

  /** GET /api/categories/:id/ */
  async get(id, { signal } = {}) {
    const response = await apiClient.get(categoryPath(id), { signal });
    return response.data;
  },

  /** POST /api/categories/ with { name, slug, description }. */
  async create(category) {
    const response = await apiClient.post(CATEGORIES_PATH, category);
    return response.data;
  },

  /** PATCH /api/categories/:id/ with only the fields to change. */
  async update(id, changes) {
    const response = await apiClient.patch(categoryPath(id), changes);
    return response.data;
  },

  /** DELETE /api/categories/:id/ (409 if it still has products). */
  async remove(id) {
    await apiClient.delete(categoryPath(id));
  },
};

export default categoryService;
