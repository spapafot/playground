import type { ComponentType } from 'react';

import type { Breadcrumb, ServiceRoute } from '../types';

/** The route of one side navigation page: its title segment and one crumb after the root. */
export function agentCorePageRoute(options: {
  path: string;
  component: ComponentType;
  title: string;
  crumbText?: string;
}): ServiceRoute {
  const crumb: Breadcrumb = { text: options.crumbText ?? options.title, href: options.path };
  return {
    path: options.path,
    component: options.component,
    pageTitle: () => options.title,
    breadcrumbs: () => [crumb],
  };
}
