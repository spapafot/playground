import {
  DeleteIndexPolicyCommand,
  DescribeFieldIndexesCommand,
  DescribeIndexPoliciesCommand,
  type FieldIndex as SdkFieldIndex,
  PutIndexPolicyCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { type LogSettingsClients, describeLogGroup, toIsoTime } from './log-settings-clients.js';

export interface IndexPolicy {
  fields: string[];
  /** LOG_GROUP for the group's own policy, ACCOUNT for one it inherits. */
  source: string;
  lastUpdateTime: string | null;
}

export interface FieldIndex {
  name: string;
  /** FIELD_INDEX or FACET. */
  type: string;
  /** CUSTOM for the policy's fields, DEFAULT for the ones every group has. */
  category: string;
  firstEventTime: string | null;
  lastEventTime: string | null;
  lastScanTime: string | null;
}

export interface FieldIndexSettings {
  policy: IndexPolicy | null;
  fieldIndexes: FieldIndex[];
}

function readFields(policyDocument: string | undefined): string[] {
  try {
    const parsed = JSON.parse(policyDocument ?? '{}') as { Fields?: unknown };
    return Array.isArray(parsed.Fields)
      ? parsed.Fields.filter((field): field is string => typeof field === 'string')
      : [];
  } catch {
    return [];
  }
}

function toFieldIndex(index: SdkFieldIndex): FieldIndex {
  return {
    name: index.fieldIndexName ?? '',
    type: index.type ?? 'FIELD_INDEX',
    category: index.indexCategory ?? 'CUSTOM',
    firstEventTime: toIsoTime(index.firstEventTime),
    lastEventTime: toIsoTime(index.lastEventTime),
    lastScanTime: toIsoTime(index.lastScanTime),
  };
}

export function createFieldIndexesService(clients: LogSettingsClients) {
  async function getFieldIndexes(logGroupName: string): Promise<FieldIndexSettings> {
    await describeLogGroup(clients.logs(), logGroupName);
    const [policies, indexes] = await Promise.all([
      clients
        .logs()
        .send(new DescribeIndexPoliciesCommand({ logGroupIdentifiers: [logGroupName] })),
      clients.logs().send(new DescribeFieldIndexesCommand({ logGroupIdentifiers: [logGroupName] })),
    ]);
    const policy = policies.indexPolicies?.[0];
    return {
      policy: policy
        ? {
            fields: readFields(policy.policyDocument),
            source: policy.source ?? 'LOG_GROUP',
            lastUpdateTime: toIsoTime(policy.lastUpdateTime),
          }
        : null,
      fieldIndexes: (indexes.fieldIndexes ?? []).map(toFieldIndex),
    };
  }

  async function putIndexPolicy(logGroupName: string, fields: string[]): Promise<void> {
    await clients.logs().send(
      new PutIndexPolicyCommand({
        logGroupIdentifier: logGroupName,
        policyDocument: JSON.stringify({ Fields: fields }),
      }),
    );
  }

  async function deleteIndexPolicy(logGroupName: string): Promise<void> {
    await clients.logs().send(new DeleteIndexPolicyCommand({ logGroupIdentifier: logGroupName }));
  }

  return { getFieldIndexes, putIndexPolicy, deleteIndexPolicy };
}

export type FieldIndexesService = ReturnType<typeof createFieldIndexesService>;
