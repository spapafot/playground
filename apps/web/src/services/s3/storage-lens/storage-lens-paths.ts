import { S3_BASE_PATH } from '../s3-paths';

const STORAGE_LENS_PATH = `${S3_BASE_PATH}/lens`;

function dashboardPath(name: string): string {
  return `${STORAGE_LENS_PATH}/dashboard/${encodeURIComponent(name)}`;
}

export const storageLensPaths = {
  list: STORAGE_LENS_PATH,
  create: `${STORAGE_LENS_PATH}/create`,
  dashboardPattern: `${STORAGE_LENS_PATH}/dashboard/:dashboard`,
  editPattern: `${STORAGE_LENS_PATH}/dashboard/:dashboard/edit`,

  dashboard: dashboardPath,
  edit: (name: string) => `${dashboardPath(name)}/edit`,
};
