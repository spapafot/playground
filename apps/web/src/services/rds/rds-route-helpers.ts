import type { Breadcrumb, RouteParams } from '../types';

/** One breadcrumb; the shell adds the "Aurora and RDS" root before the route's own crumbs. */
export function crumb(text: string, href: string): Breadcrumb {
  return { text, href };
}

/** The decoded :id of a database, snapshot or integration route. */
export function id(params: RouteParams): string {
  return params.id ?? '';
}

/** The decoded :name of a group, subscription or proxy route. */
export function name(params: RouteParams): string {
  return params.name ?? '';
}
