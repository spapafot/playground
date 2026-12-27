import {
  type DescribeSecretCommandOutput,
  GetSecretValueCommand,
  PutSecretValueCommand,
  type SecretsManagerClient,
  UpdateSecretVersionStageCommand,
} from '@aws-sdk/client-secrets-manager';
import { fromJsonText, toJsonText } from '../bedrock-agentcore/shared/exact-json.js';
import { assertLoadedState } from '../shared/loaded-state.js';
import type { OnFailure } from '../shared/reported-rollback.js';

const HTTP_BAD_REQUEST = 400;
export const CURRENT_STAGE = 'AWSCURRENT';
const PREVIOUS_STAGE = 'AWSPREVIOUS';
/** The key of a database secret's value that AWS's functions for alternating users read. */
const ADMIN_SECRET_KEY = 'masterarn';

/** Who changes the password. The value itself never leaves the API. */
export interface RotationStrategyDto {
  /** The secret that performs the rotation with alternating users, null for a single user. */
  adminSecretArn: string | null;
  /** The version of the value that this was read from. */
  versionId: string | null;
}

export interface RotationStrategyInput {
  adminSecretArn: string | null;
  loaded?: Pick<RotationStrategyDto, 'versionId'>;
}

/** The value of a secret for a database, which names its engine. Null for any other value. */
function parseDatabaseValue(secretString: string | undefined): Record<string, unknown> | null {
  try {
    const value = fromJsonText(secretString ?? '');
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
    return 'engine' in value && typeof value.engine === 'string' ? { ...value } : null;
  } catch {
    return null;
  }
}

function adminSecretOf({ [ADMIN_SECRET_KEY]: arn }: Record<string, unknown>): string | null {
  return typeof arn === 'string' && arn !== '' ? arn : null;
}

function noDatabaseError(secretId: string): Error {
  return Object.assign(
    new Error(
      `The value of ${secretId} doesn't name a database engine, so it has no rotation strategy.`,
    ),
    { name: 'InvalidRequestException', $metadata: { httpStatusCode: HTTP_BAD_REQUEST } },
  );
}

/** Null when the value is not one of a database. */
export async function readRotationStrategy(
  client: SecretsManagerClient,
  secretId: string,
): Promise<RotationStrategyDto | null> {
  const output = await client.send(new GetSecretValueCommand({ SecretId: secretId }));
  const value = parseDatabaseValue(output.SecretString);
  return value && { adminSecretArn: adminSecretOf(value), versionId: output.VersionId ?? null };
}

function versionWith(secret: DescribeSecretCommandOutput, stage: string): string | undefined {
  return Object.entries(secret.VersionIdsToStages ?? {}).find(([, stages]) =>
    stages.includes(stage),
  )?.[0];
}

/**
 * Stores the strategy in the value of the secret. The rest of the value stays as it is. `secret` is
 * the secret as it was before, for the labels to restore when a later step fails.
 */
export async function saveRotationStrategy(
  client: SecretsManagerClient,
  secretId: string,
  { adminSecretArn, loaded }: RotationStrategyInput,
  secret: DescribeSecretCommandOutput,
  onFailure: OnFailure,
): Promise<void> {
  const current = await client.send(new GetSecretValueCommand({ SecretId: secretId }));
  assertLoadedState(`The value of ${secretId}`, loaded?.versionId, current.VersionId ?? null);
  const value = parseDatabaseValue(current.SecretString);
  if (!value) throw noDatabaseError(secretId);
  if (adminSecretOf(value) === adminSecretArn) return;

  if (adminSecretArn === null) delete value[ADMIN_SECRET_KEY];
  else value[ADMIN_SECRET_KEY] = adminSecretArn;
  const { VersionId } = await client.send(
    new PutSecretValueCommand({ SecretId: secretId, SecretString: toJsonText(value) }),
  );
  onFailure(async () => {
    const labels = [
      [CURRENT_STAGE, current.VersionId],
      // Moving AWSCURRENT back labels the new version AWSPREVIOUS. Without a version that had the
      // label before, it only goes away.
      [PREVIOUS_STAGE, versionWith(secret, PREVIOUS_STAGE)],
    ] as const;
    for (const [stage, versionId] of labels) {
      await client.send(
        new UpdateSecretVersionStageCommand({
          SecretId: secretId,
          VersionStage: stage,
          MoveToVersionId: versionId,
          // Refused when the label has moved on since, so a newer value is never taken back
          RemoveFromVersionId: VersionId,
        }),
      );
    }
  });
}
