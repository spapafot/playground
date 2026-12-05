import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { DYNAMODB_BASE_PATH, dynamodbPaths } from './dynamodb-paths';

const TablesListPage = lazy(async () => ({
  default: (await import('./tables/TablesListPage')).TablesListPage,
}));
const CreateTablePage = lazy(async () => ({
  default: (await import('./tables/create-table/CreateTablePage')).CreateTablePage,
}));
const TableDetailPage = lazy(async () => ({
  default: (await import('./tables/table-detail/TableDetailPage')).TableDetailPage,
}));
const EditCapacityPage = lazy(async () => ({
  default: (await import('./tables/edit-capacity/EditCapacityPage')).EditCapacityPage,
}));
const ExploreItemsPage = lazy(async () => ({
  default: (await import('./explore/ExploreItemsPage')).ExploreItemsPage,
}));
const CreateItemPage = lazy(async () => ({
  default: (await import('./item-editor/ItemEditorPage')).CreateItemPage,
}));
const EditItemPage = lazy(async () => ({
  default: (await import('./item-editor/ItemEditorPage')).EditItemPage,
}));
const DuplicateItemPage = lazy(async () => ({
  default: (await import('./item-editor/ItemEditorPage')).DuplicateItemPage,
}));

const TABLES_BREADCRUMB: Breadcrumb = { text: 'Tables', href: dynamodbPaths.tables };
const EXPLORE_ITEMS_BREADCRUMB: Breadcrumb = {
  text: 'Explore items',
  href: dynamodbPaths.exploreItems,
};

function tableBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const tableName = params.name ?? '';
  return [TABLES_BREADCRUMB, { text: tableName, href: dynamodbPaths.table(tableName) }];
}

function itemEditorBreadcrumbs(params: RouteParams, pageText: string, href: string): Breadcrumb[] {
  const tableName = params.table ?? '';
  return [
    { text: `Explore items: ${tableName}`, href: dynamodbPaths.exploreTable(tableName) },
    { text: pageText, href },
  ];
}

export const dynamodbService: ServiceDefinition = {
  id: 'dynamodb',
  name: 'DynamoDB',
  fullName: 'DynamoDB',
  documentTitleName: 'DynamoDB',
  description: 'Managed NoSQL Database',
  category: 'Database',
  icon: SERVICE_ICONS.dynamodb,
  basePath: DYNAMODB_BASE_PATH,
  homePath: dynamodbPaths.tables,
  navItems: [
    { type: 'divider' },
    { type: 'link', text: 'Tables', href: dynamodbPaths.tables },
    { type: 'link', text: 'Explore items', href: dynamodbPaths.exploreItems },
  ],
  routes: [
    {
      path: dynamodbPaths.tables,
      component: TablesListPage,
      pageTitle: () => 'List tables',
      breadcrumbs: () => [TABLES_BREADCRUMB],
    },
    {
      path: dynamodbPaths.createTable,
      component: CreateTablePage,
      pageTitle: () => 'Create table',
      closesNavigation: true,
      breadcrumbs: () => [
        TABLES_BREADCRUMB,
        { text: 'Create table', href: dynamodbPaths.createTable },
      ],
    },
    {
      path: dynamodbPaths.tablePattern,
      component: TableDetailPage,
      pageTitle: () => 'View table',
      breadcrumbs: tableBreadcrumbs,
    },
    {
      path: dynamodbPaths.editCapacityPattern,
      component: EditCapacityPage,
      pageTitle: () => 'Edit capacity',
      breadcrumbs: (params) => [
        ...tableBreadcrumbs(params),
        { text: 'Edit capacity', href: dynamodbPaths.editCapacity(params.name ?? '') },
      ],
    },
    {
      path: dynamodbPaths.exploreItems,
      component: ExploreItemsPage,
      pageTitle: () => 'Items',
      breadcrumbs: () => [EXPLORE_ITEMS_BREADCRUMB],
    },
    {
      path: dynamodbPaths.exploreTablePattern,
      component: ExploreItemsPage,
      pageTitle: () => 'Items',
      breadcrumbs: (params) => [
        EXPLORE_ITEMS_BREADCRUMB,
        {
          text: params.table ?? '',
          href: dynamodbPaths.exploreTable(params.table ?? ''),
        },
      ],
    },
    {
      path: dynamodbPaths.createItemPattern,
      component: CreateItemPage,
      pageTitle: () => 'Create item',
      closesNavigation: true,
      breadcrumbs: (params) =>
        itemEditorBreadcrumbs(params, 'Create item', dynamodbPaths.createItem(params.table ?? '')),
    },
    {
      path: dynamodbPaths.editItemPattern,
      component: EditItemPage,
      pageTitle: () => 'Edit item',
      closesNavigation: true,
      breadcrumbs: (params) =>
        itemEditorBreadcrumbs(
          params,
          'Edit item',
          `${dynamodbPaths.exploreTable(params.table ?? '')}/edit-item`,
        ),
    },
    {
      path: dynamodbPaths.duplicateItemPattern,
      component: DuplicateItemPage,
      pageTitle: () => 'Create item',
      closesNavigation: true,
      breadcrumbs: (params) =>
        itemEditorBreadcrumbs(
          params,
          'Create item',
          `${dynamodbPaths.exploreTable(params.table ?? '')}/duplicate-item`,
        ),
    },
  ],
};
