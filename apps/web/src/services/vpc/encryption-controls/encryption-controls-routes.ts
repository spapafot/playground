import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { encryptionControlPaths } from '../vpc-paths';
import {
  ENCRYPTION_CONTROLS_TITLE,
  MODIFY_ENCRYPTION_CONTROL_SEGMENT,
  MODIFY_ENCRYPTION_CONTROL_TITLE,
} from './encryption-control-display';

const EncryptionControlListPage = lazy(async () => ({
  default: (await import('./EncryptionControlListPage')).EncryptionControlListPage,
}));
const EncryptionControlDetailPage = lazy(async () => ({
  default: (await import('./EncryptionControlDetailPage')).EncryptionControlDetailPage,
}));
const CreateEncryptionControlPage = lazy(async () => ({
  default: (await import('./CreateEncryptionControlPage')).CreateEncryptionControlPage,
}));
const ModifyEncryptionControlPage = lazy(async () => ({
  default: (await import('./ModifyEncryptionControlPage')).ModifyEncryptionControlPage,
}));

export const encryptionControlsRoutes = resourceRoutes({
  paths: encryptionControlPaths,
  listTitle: ENCRYPTION_CONTROLS_TITLE,
  resourceType: 'encryption control',
  list: EncryptionControlListPage,
  details: EncryptionControlDetailPage,
  create: CreateEncryptionControlPage,
  subpages: [
    {
      segment: MODIFY_ENCRYPTION_CONTROL_SEGMENT,
      title: MODIFY_ENCRYPTION_CONTROL_TITLE,
      component: ModifyEncryptionControlPage,
    },
  ],
});
