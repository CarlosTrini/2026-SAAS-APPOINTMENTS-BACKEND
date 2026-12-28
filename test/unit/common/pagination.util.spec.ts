import { buildPaginatedResponse } from '@common/utils/pagination.util.js';

describe('pagination.util (buildPaginatedResponse)', () => {
  it('calculates pagination metadata correctly for the first page', () => {
    const docs = [{ id: 1 }, { id: 2 }];
    const result = buildPaginatedResponse(docs, 25, 1, 10);

    expect(result).toEqual({
      docs,
      totalDocs: 25,
      totalPages: 3,
      page: 1,
      limit: 10,
      hasNextPage: true,
      hasPrevPage: false,
      prevPage: null,
      nextPage: 2,
    });
  });

  it('calculates pagination metadata correctly for a middle page', () => {
    const docs = [{ id: 11 }, { id: 12 }];
    const result = buildPaginatedResponse(docs, 25, 2, 10);

    expect(result).toEqual({
      docs,
      totalDocs: 25,
      totalPages: 3,
      page: 2,
      limit: 10,
      hasNextPage: true,
      hasPrevPage: true,
      prevPage: 1,
      nextPage: 3,
    });
  });

  it('calculates pagination metadata correctly for the final page', () => {
    const docs = [{ id: 21 }];
    const result = buildPaginatedResponse(docs, 25, 3, 10);

    expect(result).toEqual({
      docs,
      totalDocs: 25,
      totalPages: 3,
      page: 3,
      limit: 10,
      hasNextPage: false,
      hasPrevPage: true,
      prevPage: 2,
      nextPage: null,
    });
  });

  it('handles exact single-page boundary (totalDocs === limit)', () => {
    const docs = Array.from({ length: 10 }, (_, idx) => ({ id: idx + 1 }));
    const result = buildPaginatedResponse(docs, 10, 1, 10);

    expect(result).toEqual({
      docs,
      totalDocs: 10,
      totalPages: 1,
      page: 1,
      limit: 10,
      hasNextPage: false,
      hasPrevPage: false,
      prevPage: null,
      nextPage: null,
    });
  });

  it('handles totalDocs = 0 with totalPages = 0 and no prev/next pages', () => {
    const result = buildPaginatedResponse([], 0, 1, 10);

    expect(result).toEqual({
      docs: [],
      totalDocs: 0,
      totalPages: 0,
      page: 1,
      limit: 10,
      hasNextPage: false,
      hasPrevPage: false,
      prevPage: null,
      nextPage: null,
    });
  });

  it('handles page > totalPages clamping prevPage to totalPages and nextPage to null', () => {
    const result = buildPaginatedResponse([], 25, 5, 10);

    expect(result).toEqual({
      docs: [],
      totalDocs: 25,
      totalPages: 3,
      page: 5,
      limit: 10,
      hasNextPage: false,
      hasPrevPage: true,
      prevPage: 3,
      nextPage: null,
    });
  });

  it('sanitizes non-positive page, limit, and negative totalDocs', () => {
    const result = buildPaginatedResponse([], -5, 0, 0);

    expect(result).toEqual({
      docs: [],
      totalDocs: 0,
      totalPages: 0,
      page: 1,
      limit: 1,
      hasNextPage: false,
      hasPrevPage: false,
      prevPage: null,
      nextPage: null,
    });
  });
});
