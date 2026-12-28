export interface ResponseDataPaginated<T> {
  docs: T[];
  totalDocs: number;
  totalPages: number;
  page: number;
  limit: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
  prevPage: number | null;
  nextPage: number | null;
}
