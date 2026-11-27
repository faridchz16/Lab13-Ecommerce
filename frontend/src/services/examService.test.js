import { beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from './apiClient.js';
import { createExam, deleteExam, listExams } from './examService.js';

vi.mock('./apiClient.js', () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

describe('examService', () => {
  beforeEach(() => vi.resetAllMocks());

  it('lists exams with page and trimmed search', async () => {
    apiClient.get.mockResolvedValue({ data: { results: [] } });

    await listExams({ page: 2, search: ' django ' });

    expect(apiClient.get).toHaveBeenCalledWith('/exams/', {
      params: { page: 2, search: 'django' },
      signal: undefined,
    });
  });

  it('creates an exam', async () => {
    apiClient.post.mockResolvedValue({ data: { id: 1, title: 'Django REST' } });

    await expect(createExam({ title: 'Django REST' })).resolves.toEqual({ id: 1, title: 'Django REST' });
    expect(apiClient.post).toHaveBeenCalledWith('/exams/', { title: 'Django REST' });
  });

  it('deletes an exam', async () => {
    apiClient.delete.mockResolvedValue({ status: 204 });

    await deleteExam(4);

    expect(apiClient.delete).toHaveBeenCalledWith('/exams/4/');
  });
});
