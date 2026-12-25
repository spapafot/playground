import {
  type CognitoIdentityProviderClient,
  CreateUserPoolReplicaCommand,
  DeleteUserPoolReplicaCommand,
  ListUserPoolReplicasCommand,
  type ReplicaRoleType,
  type ReplicaStatusType,
  type UpdateReplicaStatusType,
  UpdateUserPoolReplicaCommand,
  type UserPoolReplicaType,
} from '@aws-sdk/client-cognito-identity-provider';

export interface UserPoolReplica {
  regionName: string;
  /** Null when the emulator leaves a value out. */
  status: ReplicaStatusType | null;
  role: ReplicaRoleType | null;
  userPoolArn: string | null;
}

function toUserPoolReplica(replica: UserPoolReplicaType): UserPoolReplica {
  return {
    regionName: replica.RegionName ?? '',
    status: replica.Status ?? null,
    role: replica.Role ?? null,
    userPoolArn: replica.UserPoolArn ?? null,
  };
}

/** The pool itself is one of them; the primary comes first. */
export async function listReplicas(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<UserPoolReplica[]> {
  const replicas: UserPoolReplica[] = [];
  let nextToken: string | undefined;
  do {
    const page = await client.send(
      new ListUserPoolReplicasCommand({ UserPoolId: userPoolId, NextToken: nextToken }),
    );
    replicas.push(...(page.UserPoolReplicas ?? []).map(toUserPoolReplica));
    nextToken = page.NextToken;
  } while (nextToken);
  return replicas.sort(
    (a, b) =>
      Number(b.role === 'PRIMARY') - Number(a.role === 'PRIMARY') ||
      a.regionName.localeCompare(b.regionName),
  );
}

/** Cognito refuses a pool that is not encrypted with a customer managed key. */
export async function createReplica(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  regionName: string,
): Promise<UserPoolReplica> {
  const { UserPoolReplica } = await client.send(
    new CreateUserPoolReplicaCommand({ UserPoolId: userPoolId, RegionName: regionName }),
  );
  return toUserPoolReplica({ RegionName: regionName, ...UserPoolReplica });
}

export async function setReplicaStatus(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  regionName: string,
  status: UpdateReplicaStatusType,
): Promise<void> {
  await client.send(
    new UpdateUserPoolReplicaCommand({
      UserPoolId: userPoolId,
      RegionName: regionName,
      Status: status,
    }),
  );
}

/** Cognito deletes only inactive replicas. */
export async function deleteReplica(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  regionName: string,
): Promise<void> {
  await client.send(
    new DeleteUserPoolReplicaCommand({ UserPoolId: userPoolId, RegionName: regionName }),
  );
}
