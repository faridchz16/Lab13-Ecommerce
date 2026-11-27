import { beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from './apiClient.js';
import { categoryService } from './categoryService.js';

vi.mock('./apiClient.js', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const category = { id: 3, name: 'Audio', slug: 'audio', description: '', product_count: 3 };

describe('categoryService', () => {
  beforeEach(() => vi.resetAllMocks());

  it('lists categories with page and search', async () => {
    apiClient.get.mockResolvedValue({ data: { count: 1, next: null, previous: null, results: [category] } });

    const data = await categoryService.list({ page: 2, search: ' aud ' });

    expect(apiClient.get).toHaveBeenCalledWith('/categories/', {
      params: { page: 2, search: 'aud' },
      signal: undefined,
    });
    expect(data.results).toEqual([category]);
  });

  it('lists the first page without filters by default', async () => {
    apiClient.get.mockResolvedValue({ data: { results: [] } });

    await categoryService.list();

    expect(apiClient.get.mock.calls[0][1].params).toEqual({ page: 1 });
  });

  it('gets one category', async () => {
    apiClient.get.mockResolvedValue({ data: category });

    await expect(categoryService.get(3)).resolves.toEqual(category);
    expect(apiClient.get).toHaveBeenCalledWith('/categories/3/', { signal: undefined });
  });

  it('creates a category', async () => {
    apiClient.post.mockResolvedValue({ data: category });
    const payload = { name: 'Audio', slug: 'audio', description: '' };

    await expect(categoryService.create(payload)).resolves.toEqual(category);
    expect(apiClient.post).toHaveBeenCalledWith('/categories/', payload);
  });

  it('updates a category', async () => {
    apiClient.patch.mockResolvedValue({ data: { ...category, description: 'Sonido' } });

    const data = await categoryService.update(3, { description: 'Sonido' });

    expect(apiClient.patch).toHaveBeenCalledWith('/categories/3/', { description: 'Sonido' });
    expect(data.description).toBe('Sonido');
  });

  it('removes a category', async () => {
    apiClient.delete.mockResolvedValue({ status: 204 });

    await categoryService.remove(3);

    expect(apiClient.delete).toHaveBeenCalledWith('/categories/3/');
  });

  it('propagates the 409 returned for a category with products', async () => {
    const error = { response: { status: 409, data: { detail: 'No se puede eliminar una categoría que tiene productos.' } } };
    apiClient.delete.mockRejectedValue(error);

    await expect(categoryService.remove(3)).rejects.toBe(error);
  });
});
