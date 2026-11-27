import { describe, expect, it } from 'vitest';
import { cleanParams, isFile, toRequestBody } from './requestUtils.js';

describe('cleanParams', () => {
  it('trims strings and drops empty values', () => {
    expect(cleanParams({ page: 1, search: '  a ', category: '', x: null, y: undefined, z: 0 })).toEqual({
      page: 1,
      search: 'a',
      z: 0,
    });
  });
});

describe('isFile', () => {
  it('recognizes files and blobs only', () => {
    expect(isFile(new File(['x'], 'x.png'))).toBe(true);
    expect(isFile(new Blob(['x']))).toBe(true);
    expect(isFile('x.png')).toBe(false);
    expect(isFile(null)).toBe(false);
  });
});

describe('toRequestBody', () => {
  it('returns a plain object without null or undefined fields', () => {
    expect(toRequestBody({ name: 'A', description: '', stock: 0, price: null, image: undefined })).toEqual({
      name: 'A',
      description: '',
      stock: 0,
    });
  });

  it('returns FormData when a file is present', () => {
    const body = toRequestBody({ name: 'A', stock: 0, image: new File(['x'], 'a.png') });
    expect(body).toBeInstanceOf(FormData);
    expect([...body.keys()]).toEqual(['name', 'stock', 'image']);
    expect(body.get('stock')).toBe('0');
  });
});
