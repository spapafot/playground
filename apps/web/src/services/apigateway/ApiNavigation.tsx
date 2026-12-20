import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';

import type { Breadcrumb, RouteChromeProps } from '../types';
import {
  buildHttpApiNavItems,
  buildRestApiNavItems,
  buildWebSocketApiNavItems,
  withApiNameCrumb,
} from './api-navigation-model';
import { useHttpApi, useRestApi } from './apigateway-queries';
import { useWebSocketApi } from './websocket-api/websocket-queries';

type NavigationProps = RouteChromeProps<SideNavigationProps.Item>;
type BreadcrumbsProps = RouteChromeProps<Breadcrumb>;

export function HttpApiNavigation({ params, render }: NavigationProps) {
  const apiId = params.apiId ?? '';
  const { data: api } = useHttpApi(apiId);
  return render(buildHttpApiNavItems(apiId, api?.name));
}

export function RestApiNavigation({ params, render }: NavigationProps) {
  const apiId = params.apiId ?? '';
  const { data: api } = useRestApi(apiId);
  return render(buildRestApiNavItems(apiId, api?.name));
}

export function WebSocketApiNavigation({ params, render }: NavigationProps) {
  const apiId = params.apiId ?? '';
  const { data: api } = useWebSocketApi(apiId);
  return render(buildWebSocketApiNavItems(apiId, api?.name));
}

export function HttpApiBreadcrumbs({ params, defaultItems, render }: BreadcrumbsProps) {
  const apiId = params.apiId ?? '';
  const { data: api } = useHttpApi(apiId);
  return render(withApiNameCrumb(defaultItems, apiId, api?.name));
}

export function RestApiBreadcrumbs({ params, defaultItems, render }: BreadcrumbsProps) {
  const apiId = params.apiId ?? '';
  const { data: api } = useRestApi(apiId);
  return render(withApiNameCrumb(defaultItems, apiId, api?.name));
}

export function WebSocketApiBreadcrumbs({ params, defaultItems, render }: BreadcrumbsProps) {
  const apiId = params.apiId ?? '';
  const { data: api } = useWebSocketApi(apiId);
  return render(withApiNameCrumb(defaultItems, apiId, api?.name));
}
