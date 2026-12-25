import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';
import type { ComponentType, ReactNode } from 'react';

import type { ServiceIconRef } from '../components/service-icons';
import type { ServiceCategory } from './categories';

export type RouteParams = Readonly<Record<string, string | undefined>>;

export interface Breadcrumb {
  text: string;
  href: string;
}

/**
 * Props of a route's own side navigation or breadcrumbs component. The component can load data
 * (a resource name, for example) and then calls render with the items the shell shows.
 */
export interface RouteChromeProps<Item> {
  /** Decoded route params, as passed to pageTitle and breadcrumbs. */
  params: RouteParams;
  /** What the shell would show without the component: the service's navItems, or breadcrumbs(). */
  defaultItems: readonly Item[];
  /**
   * activeHref is for side navigation only: the link to highlight when the path alone picks the
   * wrong one. Without it the shell picks the longest link the path starts with.
   */
  render: (items: readonly Item[], activeHref?: string) => ReactNode;
}

export interface ServiceRoute {
  /** Absolute react-router path pattern, for example "/s3/buckets/:bucket". */
  path: string;
  component: ComponentType;
  /**
   * First segment of the document title: "<pageTitle> | <service> | <region>". The query
   * string is passed too, for pages that keep part of their location there.
   */
  pageTitle: (params: RouteParams, searchParams: URLSearchParams) => string;
  /** Breadcrumbs after the service root, ending with the current page. */
  breadcrumbs: (params: RouteParams, searchParams: URLSearchParams) => Breadcrumb[];
  /** Opens the page with the side navigation closed, as the console does on form pages. */
  closesNavigation?: boolean;
  /**
   * Path and query parameters that the page changes itself while it is open, such as the item
   * chosen in a tree. The shell mounts a page anew when another parameter of its path changes,
   * and on a form page also when one of its query changes: a form must never keep the state of
   * the last resource. A page that is not mounted anew has to reset what belongs to the last item.
   */
  innerParams?: readonly string[];
  /**
   * Replaces the service's side navigation on this route, as the console does inside one
   * resource (an API's own sections, for example). Routes that share the same component keep
   * one mounted navigation, so expanded sections stay open while moving between them.
   */
  sideNavigation?: ComponentType<RouteChromeProps<SideNavigationProps.Item>>;
  /**
   * Replaces the breadcrumbs after the service root, for crumbs that need loaded data such as
   * "<name> (<id>)". Without it the shell shows breadcrumbs().
   */
  breadcrumbGroup?: ComponentType<RouteChromeProps<Breadcrumb>>;
}

export interface ServiceDefinition {
  /** Matches the service id returned by GET /api/services. */
  id: string;
  /** Short name, for example "S3". */
  name: string;
  /** Name used for the side navigation title and breadcrumb root, for example "Amazon S3". */
  fullName: string;
  /** Side navigation title when the console words it differently from fullName. */
  navigationTitle?: string;
  /** Service segment of the document title, for example "Simple Queue Service". */
  documentTitleName: string;
  description: string;
  /** Services menu category the service is listed under. */
  category: ServiceCategory;
  /** Service icon, see SERVICE_ICONS. */
  icon: ServiceIconRef;
  basePath: string;
  /** Page that the service name links to. */
  homePath: string;
  navItems: SideNavigationProps.Item[];
  /**
   * A control the side navigation shows between its title and its items on every page of the
   * service, such as IAM's search box. Without it the navigation has only the title and items.
   */
  navigationItemsControl?: ComponentType;
  routes: ServiceRoute[];
  /**
   * "standalone": the service draws its own page chrome below the top bar, because its console
   * is not built with Cloudscape (Amplify, DESIGN.md "Amplify pages"). The shell then shows only
   * the top bar, the footer and the disconnected warning around the route's page: no side
   * navigation, breadcrumbs, help panel or flashbar. Without it the page sits in the Cloudscape
   * app layout.
   */
  layout?: 'standalone';
}
