import {
  DeleteRolePermissionsBoundaryCommand,
  DeleteUserPermissionsBoundaryCommand,
  type IAMClient,
  PutRolePermissionsBoundaryCommand,
  PutUserPermissionsBoundaryCommand,
} from '@aws-sdk/client-iam';

/** Only roles and users can have a permissions boundary; groups cannot. */
export type BoundedPrincipalKind = 'role' | 'user';

export async function setPermissionsBoundary(
  client: IAMClient,
  kind: BoundedPrincipalKind,
  name: string,
  policyArn: string,
): Promise<void> {
  if (kind === 'role') {
    await client.send(
      new PutRolePermissionsBoundaryCommand({ RoleName: name, PermissionsBoundary: policyArn }),
    );
    return;
  }
  await client.send(
    new PutUserPermissionsBoundaryCommand({ UserName: name, PermissionsBoundary: policyArn }),
  );
}

export async function removePermissionsBoundary(
  client: IAMClient,
  kind: BoundedPrincipalKind,
  name: string,
): Promise<void> {
  if (kind === 'role') {
    await client.send(new DeleteRolePermissionsBoundaryCommand({ RoleName: name }));
    return;
  }
  await client.send(new DeleteUserPermissionsBoundaryCommand({ UserName: name }));
}
