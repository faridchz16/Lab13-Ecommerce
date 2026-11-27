import { beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from './apiClient.js';
import { productService } from './productService.js';

vi.mock('./apiClient.js', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const product = { id: 7, name: 'Mouse', category: { id: 2, name: 'Accesorios' } };
const pageOf = (results) => ({ count: results.length, next: null, previous: null, results });
const imageFile = () => new File(['png-bytes'], 'mouse.png', { type: 'image/png' });

describe('productService', () => {
  beforeEach(() => vi.resetAllMocks());

  describe('list', () => {
    it('requests the first page by default and returns the envelope', async () => {
      apiClient.get.mockResolvedValue({ data: pageOf([product]) });

      const data = await productService.list();

      expect(apiClient.get).toHaveBeenCalledWith('/products/', { params: { page: 1 }, signal: undefined });
      expect(data.results).toEqual([product]);
    });

    it('sends page, search, category and page size as query params', async () => {
      apiClient.get.mockResolvedValue({ data: pageOf([]) });
      const controller = new AbortController();

      await productService.list({ page: 3, search: '  mouse ', category: 2, pageSize: 24, signal: controller.signal });

      expect(apiClient.get).toHaveBeenCalledWith('/products/', {
        params: { page: 3, search: 'mouse', category: 2, page_size: 24 },
        signal: controller.signal,
      });
    });

    it('omits empty filters', async () => {
      apiClient.get.mockResolvedValue({ data: pageOf([]) });

      await productService.list({ search: '   ', category: '' });

      expect(apiClient.get.mock.calls[0][1].params).toEqual({ page: 1 });
    });
  });

  it('gets one product by id', async () => {
    apiClient.get.mockResolvedValue({ data: product });

    await expect(productService.get(7)).resolves.toEqual(product);
    expect(apiClient.get).toHaveBeenCalledWith('/products/7/', { signal: undefined });
  });

  describe('create', () => {
    it('sends JSON when there is no image', async () => {
      apiClient.post.mockResolvedValue({ data: product });
      const payload = { category_id: 2, name: 'Mouse', price: '59.90', stock: 10 };

      await expect(productService.create(payload)).resolves.toEqual(product);
      expect(apiClient.post).toHaveBeenCalledWith('/products/', payload);
    });

    it('sends FormData with every field when there is an image', async () => {
      apiClient.post.mockResolvedValue({ data: product });

      await productService.create({
        category_id: 2,
        name: 'Mouse',
        description: '',
        price: 59.9,
        stock: 10,
        image: imageFile(),
      });

      const [url, body] = apiClient.post.mock.calls[0];
      expect(url).toBe('/products/');
      expect(body).toBeInstanceOf(FormData);
      expect(body.get('category_id')).toBe('2');
      expect(body.get('name')).toBe('Mouse');
      expect(body.get('description')).toBe('');
      expect(body.get('price')).toBe('59.9');
      expect(body.get('stock')).toBe('10');
      expect(body.get('image')).toBeInstanceOf(File);
      expect(body.get('image').name).toBe('mouse.png');
    });

    it('drops an image value that is not a file', async () => {
      apiClient.post.mockResolvedValue({ data: product });

      await productService.create({ name: 'Mouse', image: 'http://127.0.0.1:8000/media/products/mouse.png' });

      expect(apiClient.post).toHaveBeenCalledWith('/products/', { name: 'Mouse' });
    });
  });

  describe('update', () => {
    it('patches only the given fields as JSON', async () => {
      apiClient.patch.mockResolvedValue({ data: { ...product, stock: 0 } });

      const data = await productService.update(7, { stock: 0 });

      expect(apiClient.patch).toHaveBeenCalledWith('/products/7/', { stock: 0 });
      expect(data.stock).toBe(0);
    });

    it('patches with FormData when a new image is chosen', async () => {
      apiClient.patch.mockResolvedValue({ data: product });

      await productService.update(7, { name: 'Mouse Pro', image: imageFile() });

      const [url, body] = apiClient.patch.mock.calls[0];
      expect(url).toBe('/products/7/');
      expect(body).toBeInstanceOf(FormData);
      expect(body.get('name')).toBe('Mouse Pro');
      expect(body.get('image')).toBeInstanceOf(File);
    });
  });

  it('removes a product', async () => {
    apiClient.delete.mockResolvedValue({ status: 204 });

    await expect(productService.remove(7)).resolves.toBeUndefined();
    expect(apiClient.delete).toHaveBeenCalledWith('/products/7/');
  });

  it('propagates API errors to the caller', async () => {
    const error = { response: { status: 400, data: { price: ['El precio no puede ser negativo.'] } } };
    apiClient.post.mockRejectedValue(error);

    await expect(productService.create({ price: '-1' })).rejects.toBe(error);
  });
});
