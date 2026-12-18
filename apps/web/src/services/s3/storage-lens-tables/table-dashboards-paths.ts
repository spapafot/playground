import { TAB_PARAM } from '../s3-paths';
import { storageLensPaths } from '../storage-lens/storage-lens-paths';

/** The tab of the "S3 Storage Lens" page that lists the dashboards for table buckets. */
export const TABLE_DASHBOARDS_TAB_ID = 'table-buckets';

const TABLE_DASHBOARDS_PATH = `${storageLensPaths.list}/tables`;

function dashboardPath(name: string): string {
  return `${TABLE_DASHBOARDS_PATH}/dashboard/${encodeURIComponent(name)}`;
}

export const tableDashboardPaths = {
  list: `${storageLensPaths.list}?${TAB_PARAM}=${TABLE_DASHBOARDS_TAB_ID}`,
  create: `${TABLE_DASHBOARDS_PATH}/create`,
  dashboardPattern: `${TABLE_DASHBOARDS_PATH}/dashboard/:dashboard`,
  editPattern: `${TABLE_DASHBOARDS_PATH}/dashboard/:dashboard/edit`,

  dashboard: dashboardPath,
  edit: (name: string) => `${dashboardPath(name)}/edit`,
};
