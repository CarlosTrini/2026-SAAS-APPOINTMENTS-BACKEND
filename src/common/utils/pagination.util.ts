import type { ResponseDataPaginated } from '../dtos/paginated-response.dto.js';

// Construye el objeto estándar ResponseDataPaginated<T> con totalPages, flags y punteros prevPage/nextPage.
export function buildPaginatedResponse<T>(
  docs: T[],
  totalDocs: number,
  page: number,
  limit: number,
): ResponseDataPaginated<T> {
  const safeTotalDocs = Math.max(0, totalDocs);
  const safeLimit = Math.max(1, limit);
  const safePage = Math.max(1, page);
  const totalPages =
    safeTotalDocs === 0 ? 0 : Math.ceil(safeTotalDocs / safeLimit);
  const hasNextPage = totalPages > 0 && safePage < totalPages;
  const hasPrevPage = totalPages > 0 && safePage > 1;
  const prevPage = hasPrevPage ? Math.min(safePage - 1, totalPages) : null;
  const nextPage = hasNextPage ? safePage + 1 : null;

  return {
    docs,
    totalDocs: safeTotalDocs,
    totalPages,
    page: safePage,
    limit: safeLimit,
    hasNextPage,
    hasPrevPage,
    prevPage,
    nextPage,
  };
}
