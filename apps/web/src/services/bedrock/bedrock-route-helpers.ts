import type { ComponentType } from 'react';

import type { Breadcrumb, ServiceRoute } from '../types';

/**
 * The route of one side navigation page: its document title segment and a single crumb after
 * "Amazon Bedrock". Pass crumbText when the crumb differs from the title (the console titles
 * Inference profiles "Cross-region inference", for example).
 */
export function bedrockPageRoute(options: {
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
