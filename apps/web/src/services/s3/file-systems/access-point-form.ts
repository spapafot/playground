import { wholeNumberError } from '../shared/whole-number';
import {
  groupListError,
  MAX_POSIX_ID,
  parseGroupList,
  permissionsError,
  rootDirectoryError,
} from './file-system-text';
import type { CreateFileSystemAccessPointInput } from './file-systems-types';

const POSIX_ID_RANGE = { min: 0, max: MAX_POSIX_ID };

/** The form "Create access point" of a file system, with its numbers as typed. */
export interface AccessPointFormValues {
  name: string;
  path: string;
  hasPosixUser: boolean;
  uid: string;
  gid: string;
  secondaryGids: string;
  createsDirectory: boolean;
  ownerUid: string;
  ownerGid: string;
  permissions: string;
}

export const EMPTY_ACCESS_POINT_FORM: AccessPointFormValues = {
  name: '',
  path: '',
  hasPosixUser: false,
  uid: '',
  gid: '',
  secondaryGids: '',
  createsDirectory: false,
  ownerUid: '',
  ownerGid: '',
  permissions: '755',
};

export type AccessPointFormErrors = Partial<Record<keyof AccessPointFormValues, string>>;

/** The root directory of the file system always exists, so it can't be created. */
export function canCreateDirectory({ path }: AccessPointFormValues): boolean {
  return path !== '' && path !== '/';
}

function createsRootDirectory(form: AccessPointFormValues): boolean {
  return form.createsDirectory && canCreateDirectory(form);
}

export function validateAccessPointForm(form: AccessPointFormValues): AccessPointFormErrors {
  return {
    path: rootDirectoryError(form.path),
    ...(form.hasPosixUser && {
      uid: wholeNumberError(form.uid, POSIX_ID_RANGE),
      gid: wholeNumberError(form.gid, POSIX_ID_RANGE),
      secondaryGids: groupListError(form.secondaryGids),
    }),
    ...(createsRootDirectory(form) && {
      ownerUid: wholeNumberError(form.ownerUid, POSIX_ID_RANGE),
      ownerGid: wholeNumberError(form.ownerGid, POSIX_ID_RANGE),
      permissions: permissionsError(form.permissions),
    }),
  };
}

/** The request without its tags. Call it only with a form that has no errors. */
export function toAccessPointInput(form: AccessPointFormValues): CreateFileSystemAccessPointInput {
  const secondaryGids = parseGroupList(form.secondaryGids);
  return {
    ...(form.hasPosixUser && {
      posixUser: {
        uid: Number(form.uid),
        gid: Number(form.gid),
        ...(secondaryGids.length > 0 && { secondaryGids }),
      },
    }),
    ...(form.path && {
      rootDirectory: {
        path: form.path,
        ...(createsRootDirectory(form) && {
          creation: {
            ownerUid: Number(form.ownerUid),
            ownerGid: Number(form.ownerGid),
            permissions: form.permissions,
          },
        }),
      },
    }),
  };
}
