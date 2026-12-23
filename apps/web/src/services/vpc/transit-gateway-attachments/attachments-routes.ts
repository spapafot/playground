import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { transitGatewayAttachmentPaths } from '../vpc-paths';
import { MODIFY_SEGMENT, MODIFY_TITLE } from './attachment-pages';

const AttachmentListPage = lazy(async () => ({
  default: (await import('./AttachmentListPage')).AttachmentListPage,
}));
const AttachmentDetailPage = lazy(async () => ({
  default: (await import('./AttachmentDetailPage')).AttachmentDetailPage,
}));
const CreateAttachmentPage = lazy(async () => ({
  default: (await import('./CreateAttachmentPage')).CreateAttachmentPage,
}));
const ModifyAttachmentPage = lazy(async () => ({
  default: (await import('./ModifyAttachmentPage')).ModifyAttachmentPage,
}));

export const transitGatewayAttachmentsRoutes = resourceRoutes({
  paths: transitGatewayAttachmentPaths,
  listTitle: 'Transit gateway attachments',
  resourceType: 'transit gateway attachment',
  list: AttachmentListPage,
  details: AttachmentDetailPage,
  create: CreateAttachmentPage,
  subpages: [{ segment: MODIFY_SEGMENT, title: MODIFY_TITLE, component: ModifyAttachmentPage }],
});
