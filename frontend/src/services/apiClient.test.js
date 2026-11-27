import { describe, expect, it } from 'vitest';
import apiClient from './apiClient.js';
import { API_BASE_URL, API_TIMEOUT_MS } from './config.js';

// Runs the real Axios request pipeline and returns the final config instead
// of sending anything over the network.
const capture = (config) =>
  apiClient.request({
    ...config,
    adapter: async (finalConfig) => ({
      data: finalConfig,
      status: 200,
      statusText: 'OK',
      headers: {},
      config: finalConfig,
    }),
  });

describe('apiClient', () => {
  it('uses the base URL and timeout from config.js', () => {
    expect(apiClient.defaults.baseURL).toBe(API_BASE_URL);
    expect(apiClient.defaults.timeout).toBe(API_TIMEOUT_MS);
  });

  it('sends plain objects as JSON', async () => {
    const { data: config } = await capture({ method: 'post', url: '/exams/', data: { title: 'Django' } });

    expect(config.data).toBe('{"title":"Django"}');
    expect(config.headers.getContentType()).toMatch(/application\/json/);
  });

  it('keeps FormData untouched so the image is uploaded as multipart', async () => {
    const formData = new FormData();
    formData.append('name', 'Mouse');
    formData.append('image', new File(['png'], 'mouse.png', { type: 'image/png' }));

    const { data: config } = await capture({ method: 'post', url: '/products/', data: formData });

    expect(config.data).toBe(formData);
    expect(String(config.headers.getContentType() ?? '')).not.toMatch(/application\/json/);
  });
});
