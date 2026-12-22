import type { ComponentType } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../types';
import type { ResourcePaths } from './vpc-paths';

interface ResourceSubpage {
  /** The segment after the ID, for example "edit-secondary-addresses". */
  segment: string;
  title: string;
  component: ComponentType;
}

interface ResourceRoutesOptions {
  paths: ResourcePaths;
  /** The list's title, for example "NAT gateways". */
  listTitle: string;
  /** For example "NAT gateway"; the details page is titled "NAT gateway details". */
  resourceType: string;
  list: ComponentType;
  details: ComponentType;
  create?: ComponentType;
  /** Form pages under one resource. */
  subpages?: readonly ResourceSubpage[];
}

/** The routes of an area: list, "Create <resource>", "<resource> details" and its form pages. */
export function resourceRoutes({
  paths,
  listTitle,
  resourceType,
  list,
  details,
  create,
  subpages = [],
}: ResourceRoutesOptions): ServiceRoute[] {
  const listCrumb: Breadcrumb = { text: listTitle, href: paths.list };
  const idOf = (params: RouteParams) => params[paths.idParam] ?? '';
  const detailCrumb = (params: RouteParams): Breadcrumb => ({
    text: idOf(params),
    href: paths.details(idOf(params)),
  });
  const createTitle = `Create ${resourceType}`;
  // "create" comes before the ID parameter, which would match it too
  return [
    {
      path: paths.list,
      component: list,
      pageTitle: () => listTitle,
      breadcrumbs: () => [listCrumb],
    },
    ...(create
      ? [
          {
            path: paths.createPattern,
            component: create,
            pageTitle: () => createTitle,
            breadcrumbs: () => [listCrumb, { text: createTitle, href: paths.createPattern }],
            closesNavigation: true,
          },
        ]
      : []),
    {
      path: paths.detailsPattern,
      component: details,
      pageTitle: () => `${resourceType.charAt(0).toUpperCase()}${resourceType.slice(1)} details`,
      breadcrumbs: (params) => [listCrumb, detailCrumb(params)],
    },
    ...subpages.map(({ segment, title, component }) => ({
      path: paths.subpagePattern(segment),
      component,
      pageTitle: () => title,
      breadcrumbs: (params: RouteParams) => [
        listCrumb,
        detailCrumb(params),
        { text: title, href: paths.subpage(idOf(params), segment) },
      ],
      closesNavigation: true,
    })),
  ];
}
