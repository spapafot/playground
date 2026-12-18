import { S3_BASE_PATH } from '../s3-paths';

const JOBS_PATH = `${S3_BASE_PATH}/jobs`;

export const batchJobPaths = {
  list: JOBS_PATH,
  create: `${JOBS_PATH}/create`,
  detailPattern: `${JOBS_PATH}/:job`,
  detail: (id: string) => `${JOBS_PATH}/${encodeURIComponent(id)}`,
};
