import { describe, expect, it } from 'vitest';

import { s3Service } from './s3-service';

/** The last path segments of the pages that hold a form. */
const FORM_SEGMENTS = new Set([
  'create',
  'create-grant',
  'create-index',
  'create-table',
  'create_folder',
  'delete',
  'edit',
  'empty',
  'register-location',
  'upload',
]);

function lastSegment(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

describe('s3Service routes', () => {
  it('should close the side navigation on every create, edit, delete and upload page', () => {
    const formRoutes = s3Service.routes.filter((route) =>
      FORM_SEGMENTS.has(lastSegment(route.path)),
    );

    const openFormPaths = formRoutes
      .filter((route) => route.closesNavigation !== true)
      .map((route) => route.path);
    expect(openFormPaths).toEqual([]);
  });

  it('should keep the side navigation open on list and detail pages', () => {
    const pagePaths = ['/s3/buckets', '/s3/buckets/:bucket', '/s3/table-buckets', '/s3/ap'];

    const closingPaths = s3Service.routes
      .filter((route) => pagePaths.includes(route.path) && route.closesNavigation)
      .map((route) => route.path);

    expect(closingPaths).toEqual([]);
  });
});
