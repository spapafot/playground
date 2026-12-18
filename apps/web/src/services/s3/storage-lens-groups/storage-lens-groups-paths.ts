import { S3_BASE_PATH } from '../s3-paths';

const GROUPS_PATH = `${S3_BASE_PATH}/lens-groups`;

function groupPath(name: string): string {
  return `${GROUPS_PATH}/group/${encodeURIComponent(name)}`;
}

export const storageLensGroupPaths = {
  list: GROUPS_PATH,
  create: `${GROUPS_PATH}/create`,
  groupPattern: `${GROUPS_PATH}/group/:group`,
  editPattern: `${GROUPS_PATH}/group/:group/edit`,

  group: groupPath,
  edit: (name: string) => `${groupPath(name)}/edit`,
};
