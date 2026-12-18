import { S3_BASE_PATH } from '../s3-paths';

export const accountSettingsPaths = {
  overview: `${S3_BASE_PATH}/settings`,
  editPublicAccess: `${S3_BASE_PATH}/settings/public_access_block/edit`,
};
