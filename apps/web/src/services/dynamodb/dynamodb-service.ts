import { lazy, type ComponentType } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition, ServiceRoute } from '../types';
import { TableSideNavigation } from './dynamodb-navigation';
import { DYNAMODB_BASE_PATH, dynamodbPaths } from './dynamodb-paths';

const DashboardPage = lazy(async () => ({
  default: (await import('./dashboard/DashboardPage')).DashboardPage,
}));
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
const EditPitrPage = lazy(async () => ({
  default: (await import('./tables/settings-pages/EditPitrPage')).EditPitrPage,
}));
const ManageEncryptionPage = lazy(async () => ({
  default: (await import('./tables/settings-pages/ManageEncryptionPage')).ManageEncryptionPage,
}));
const UpdateTableClassPage = lazy(async () => ({
  default: (await import('./tables/settings-pages/UpdateTableClassPage')).UpdateTableClassPage,
}));
const EditWarmThroughputPage = lazy(async () => ({
  default: (await import('./tables/settings-pages/EditWarmThroughputPage')).EditWarmThroughputPage,
}));
const EditPolicyPage = lazy(async () => ({
  default: (await import('./tables/permissions/EditPolicyPage')).EditPolicyPage,
}));
const CreateIndexPage = lazy(async () => ({
  default: (await import('./indexes/CreateIndexPage')).CreateIndexPage,
}));
const CreateVectorIndexPage = lazy(async () => ({
  default: (await import('./indexes/CreateIndexPage')).CreateVectorIndexPage,
}));
const CreateTriggerPage = lazy(async () => ({
  default: (await import('./tables/streams/CreateTriggerPage')).CreateTriggerPage,
}));
const RestorePointInTimePage = lazy(async () => ({
  default: (await import('./backups/RestorePages')).RestorePointInTimePage,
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
const PartiqlEditorPage = lazy(async () => ({
  default: (await import('./partiql/PartiqlEditorPage')).PartiqlEditorPage,
}));
const BackupsPage = lazy(async () => ({
  default: (await import('./backups/BackupsPage')).BackupsPage,
}));
const CreateBackupPage = lazy(async () => ({
  default: (await import('./backups/CreateBackupPage')).CreateBackupPage,
}));
const RestoreBackupPage = lazy(async () => ({
  default: (await import('./backups/RestorePages')).RestoreBackupPage,
}));
const ExportsPage = lazy(async () => ({
  default: (await import('./exports/ExportsPage')).ExportsPage,
}));
const ExportTablePage = lazy(async () => ({
  default: (await import('./exports/ExportTablePage')).ExportTablePage,
}));
const ExportDetailPage = lazy(async () => ({
  default: (await import('./exports/ExportDetailPage')).ExportDetailPage,
}));
const ImportsPage = lazy(async () => ({
  default: (await import('./imports/ImportsTable')).ImportsPage,
}));
const ImportTablePage = lazy(async () => ({
  default: (await import('./imports/ImportTablePage')).ImportTablePage,
}));
const ImportDetailPage = lazy(async () => ({
  default: (await import('./imports/ImportDetailPage')).ImportDetailPage,
}));
const BulkOperationsPage = lazy(async () => ({
  default: (await import('./bulk-operations/BulkOperationsPage')).BulkOperationsPage,
}));
const StartBulkPutPage = lazy(async () => ({
  default: (await import('./bulk-operations/StartBulkPutPage')).StartBulkPutPage,
}));
const BulkOperationDetailPage = lazy(async () => ({
  default: (await import('./bulk-operations/BulkOperationDetailPage')).BulkOperationDetailPage,
}));

const DASHBOARD_BREADCRUMB: Breadcrumb = { text: 'Dashboard', href: dynamodbPaths.dashboard };
const TABLES_BREADCRUMB: Breadcrumb = { text: 'Tables', href: dynamodbPaths.tables };
const EXPLORE_ITEMS_BREADCRUMB: Breadcrumb = {
  text: 'Explore items',
  href: dynamodbPaths.exploreItems,
};
const BACKUPS_BREADCRUMB: Breadcrumb = { text: 'Backups', href: dynamodbPaths.backups };
const EXPORTS_BREADCRUMB: Breadcrumb = { text: 'Exports to S3', href: dynamodbPaths.exports };
const IMPORTS_BREADCRUMB: Breadcrumb = { text: 'Imports from S3', href: dynamodbPaths.imports };
const BULK_OPERATIONS_BREADCRUMB: Breadcrumb = {
  text: 'Bulk put items',
  href: dynamodbPaths.bulkOperations,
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

/** A form page of one table, such as Edit PITR, under the table's breadcrumb. */
function tableFormRoute(
  path: string,
  component: ComponentType,
  title: string,
  href: (tableName: string) => string,
): ServiceRoute {
  return {
    path,
    component,
    pageTitle: () => title,
    closesNavigation: true,
    sideNavigation: TableSideNavigation,
    breadcrumbs: (params) => [
      ...tableBreadcrumbs(params),
      { text: title, href: href(params.name ?? '') },
    ],
  };
}

/** A list page reached from the side navigation. */
function listRoute(path: string, component: ComponentType, crumb: Breadcrumb): ServiceRoute {
  return { path, component, pageTitle: () => crumb.text, breadcrumbs: () => [crumb] };
}

/** A form page under a list, such as Create backup. */
function formRoute(
  path: string,
  component: ComponentType,
  parent: Breadcrumb,
  title: string,
): ServiceRoute {
  return {
    path,
    component,
    pageTitle: () => title,
    closesNavigation: true,
    breadcrumbs: () => [parent, { text: title, href: path }],
  };
}

/** The page of one export, import or bulk operation, named by its ARN. */
function arnRoute(
  path: string,
  component: ComponentType,
  parent: Breadcrumb,
  title: string,
  href: (arn: string) => string,
): ServiceRoute {
  return {
    path,
    component,
    pageTitle: () => title,
    breadcrumbs: (params) => {
      const arn = params.arn ?? '';
      return [parent, { text: arn.slice(arn.lastIndexOf('/') + 1), href: href(arn) }];
    },
  };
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
  homePath: dynamodbPaths.dashboard,
  navItems: [
    { type: 'link', text: 'Dashboard', href: dynamodbPaths.dashboard },
    { type: 'link', text: 'Tables', href: dynamodbPaths.tables },
    { type: 'link', text: 'Explore items', href: dynamodbPaths.exploreItems },
    { type: 'link', text: 'PartiQL editor', href: dynamodbPaths.partiqlEditor },
    { type: 'link', text: 'Backups', href: dynamodbPaths.backups },
    { type: 'link', text: 'Exports to S3', href: dynamodbPaths.exports },
    { type: 'link', text: 'Imports from S3', href: dynamodbPaths.imports },
    { type: 'link', text: 'Bulk put items', href: dynamodbPaths.bulkOperations },
  ],
  routes: [
    listRoute(dynamodbPaths.dashboard, DashboardPage, DASHBOARD_BREADCRUMB),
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
      sideNavigation: TableSideNavigation,
      breadcrumbs: tableBreadcrumbs,
    },
    tableFormRoute(
      dynamodbPaths.editCapacityPattern,
      EditCapacityPage,
      'Edit capacity',
      dynamodbPaths.editCapacity,
    ),
    tableFormRoute(
      dynamodbPaths.editPitrPattern,
      EditPitrPage,
      'Edit point-in-time recovery settings',
      dynamodbPaths.editPitr,
    ),
    tableFormRoute(
      dynamodbPaths.manageEncryptionPattern,
      ManageEncryptionPage,
      'Manage encryption',
      dynamodbPaths.manageEncryption,
    ),
    tableFormRoute(
      dynamodbPaths.updateTableClassPattern,
      UpdateTableClassPage,
      'Update table class',
      dynamodbPaths.updateTableClass,
    ),
    tableFormRoute(
      dynamodbPaths.editWarmThroughputPattern,
      EditWarmThroughputPage,
      'Edit warm throughput',
      dynamodbPaths.editWarmThroughput,
    ),
    tableFormRoute(
      dynamodbPaths.editPolicyPattern,
      EditPolicyPage,
      'Resource-based policy',
      dynamodbPaths.editPolicy,
    ),
    tableFormRoute(
      dynamodbPaths.createIndexPattern,
      CreateIndexPage,
      'Create index',
      dynamodbPaths.createIndex,
    ),
    tableFormRoute(
      dynamodbPaths.createVectorIndexPattern,
      CreateVectorIndexPage,
      'Create vector index',
      dynamodbPaths.createVectorIndex,
    ),
    tableFormRoute(
      dynamodbPaths.createTriggerPattern,
      CreateTriggerPage,
      'Create a trigger',
      dynamodbPaths.createTrigger,
    ),
    tableFormRoute(
      dynamodbPaths.restorePointInTimePattern,
      RestorePointInTimePage,
      'Restore table',
      dynamodbPaths.restorePointInTime,
    ),
    {
      path: dynamodbPaths.exploreItems,
      component: ExploreItemsPage,
      pageTitle: () => 'Items',
      breadcrumbs: () => [EXPLORE_ITEMS_BREADCRUMB],
    },
    {
      path: dynamodbPaths.exploreTablePattern,
      component: ExploreItemsPage,
      innerParams: ['table'],
      pageTitle: () => 'Items',
      sideNavigation: TableSideNavigation,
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
      sideNavigation: TableSideNavigation,
      breadcrumbs: (params) =>
        itemEditorBreadcrumbs(params, 'Create item', dynamodbPaths.createItem(params.table ?? '')),
    },
    {
      path: dynamodbPaths.editItemPattern,
      component: EditItemPage,
      pageTitle: () => 'Edit item',
      closesNavigation: true,
      sideNavigation: TableSideNavigation,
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
      sideNavigation: TableSideNavigation,
      breadcrumbs: (params) =>
        itemEditorBreadcrumbs(
          params,
          'Create item',
          `${dynamodbPaths.exploreTable(params.table ?? '')}/duplicate-item`,
        ),
    },
    listRoute(dynamodbPaths.partiqlEditor, PartiqlEditorPage, {
      text: 'PartiQL editor',
      href: dynamodbPaths.partiqlEditor,
    }),
    listRoute(dynamodbPaths.backups, BackupsPage, BACKUPS_BREADCRUMB),
    formRoute(
      dynamodbPaths.createBackupPath,
      CreateBackupPage,
      BACKUPS_BREADCRUMB,
      'Create backup',
    ),
    {
      path: dynamodbPaths.restoreBackupPattern,
      component: RestoreBackupPage,
      pageTitle: () => 'Restore table',
      closesNavigation: true,
      breadcrumbs: (params) => [
        BACKUPS_BREADCRUMB,
        { text: 'Restore table', href: dynamodbPaths.restoreBackup(params.arn ?? '') },
      ],
    },
    listRoute(dynamodbPaths.exports, ExportsPage, EXPORTS_BREADCRUMB),
    formRoute(
      dynamodbPaths.exportTablePath,
      ExportTablePage,
      EXPORTS_BREADCRUMB,
      'Export table to Amazon S3',
    ),
    arnRoute(
      dynamodbPaths.exportPattern,
      ExportDetailPage,
      EXPORTS_BREADCRUMB,
      'Export details',
      dynamodbPaths.export,
    ),
    listRoute(dynamodbPaths.imports, ImportsPage, IMPORTS_BREADCRUMB),
    formRoute(dynamodbPaths.importTable, ImportTablePage, IMPORTS_BREADCRUMB, 'Import from S3'),
    arnRoute(
      dynamodbPaths.importPattern,
      ImportDetailPage,
      IMPORTS_BREADCRUMB,
      'Import details',
      dynamodbPaths.import,
    ),
    listRoute(dynamodbPaths.bulkOperations, BulkOperationsPage, BULK_OPERATIONS_BREADCRUMB),
    formRoute(
      dynamodbPaths.startBulkPutPath,
      StartBulkPutPage,
      BULK_OPERATIONS_BREADCRUMB,
      'Start bulk put',
    ),
    arnRoute(
      dynamodbPaths.bulkOperationPattern,
      BulkOperationDetailPage,
      BULK_OPERATIONS_BREADCRUMB,
      'Bulk operation details',
      dynamodbPaths.bulkOperation,
    ),
  ],
};
