import { GetObjectAclCommand, PutObjectAclCommand } from '@aws-sdk/client-s3';
import { assertLoadedState } from '../../shared/loaded-state.js';
import {
  type AccessControlList,
  type AclGrant,
  OBJECT_ACL_PERMISSIONS,
  toAccessControlList,
  toAccessControlPolicy,
} from '../s3-acl.js';
import type { S3Context } from '../s3-context.js';
import { type ObjectRef, toSdkRef } from './object-ref.js';

export async function getObjectAcl(
  context: S3Context,
  object: ObjectRef,
): Promise<AccessControlList> {
  const response = await context.s3().send(new GetObjectAclCommand(toSdkRef(object)));
  return toAccessControlList(response.Owner, response.Grants, OBJECT_ACL_PERMISSIONS);
}

export async function setObjectAcl(
  context: S3Context,
  object: ObjectRef,
  grants: AclGrant[],
  loaded?: AccessControlList,
): Promise<void> {
  const current = await context.s3().send(new GetObjectAclCommand(toSdkRef(object)));
  assertLoadedState(
    `The access control list of "${object.key}"`,
    loaded,
    toAccessControlList(current.Owner, current.Grants, OBJECT_ACL_PERMISSIONS),
  );
  await context.s3().send(
    new PutObjectAclCommand({
      ...toSdkRef(object),
      AccessControlPolicy: toAccessControlPolicy(
        current.Owner ?? {},
        grants,
        OBJECT_ACL_PERMISSIONS,
      ),
    }),
  );
}
