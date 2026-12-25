import {
  DeleteIndexPolicyCommand,
  DescribeFieldIndexesCommand,
  DescribeIndexPoliciesCommand,
  type FieldIndex as SdkFieldIndex,
  PutIndexPolicyCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { mergeList } from '../../shared/merge-edit.js';
import { type LogSettingsClients, describeLogGroup, toIsoTime } from './log-settings-clients.js';

const ACCOUNT_SOURCE = 'ACCOUNT';

export interface IndexPolicy {
  fields: string[];
  /** The fields that the policy lists with a type, such as facets. The form can't edit them. */
  typedFields: string[];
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

/** The fields that one policy can index. */
export const MAX_INDEXED_FIELDS = 20;

interface IndexPolicyDocument {
  Fields?: string[];
  FieldsV2?: Record<string, unknown>;
}

function readDocument(policyDocument: string | undefined): IndexPolicyDocument {
  try {
    return JSON.parse(policyDocument ?? '{}') as IndexPolicyDocument;
  } catch {
    return {};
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
  /** The policy that applies to the group: its own one, or the account's. */
  async function describePolicy(logGroupName: string) {
    const response = await clients
      .logs()
      .send(new DescribeIndexPoliciesCommand({ logGroupIdentifiers: [logGroupName] }));
    return response.indexPolicies?.[0];
  }

  async function getFieldIndexes(logGroupName: string): Promise<FieldIndexSettings> {
    await describeLogGroup(clients.logs(), logGroupName);
    const [policy, indexes] = await Promise.all([
      describePolicy(logGroupName),
      clients.logs().send(new DescribeFieldIndexesCommand({ logGroupIdentifiers: [logGroupName] })),
    ]);
    const document = readDocument(policy?.policyDocument);
    return {
      policy: policy
        ? {
            fields: document.Fields ?? [],
            typedFields: Object.keys(document.FieldsV2 ?? {}),
            source: policy.source ?? 'LOG_GROUP',
            lastUpdateTime: toIsoTime(policy.lastUpdateTime),
          }
        : null,
      fieldIndexes: (indexes.fieldIndexes ?? []).map(toFieldIndex),
    };
  }

  /**
   * Adds and removes the fields that differ from `loaded`, the ones that the form was opened with.
   * Without it, for other clients of the API, `fields` replaces them.
   */
  async function putIndexPolicy(
    logGroupName: string,
    fields: string[],
    loaded?: string[],
  ): Promise<void> {
    const policy = await describePolicy(logGroupName);
    // The group gets a policy of its own on top of the account's
    const current = policy?.source === ACCOUNT_SOURCE ? {} : readDocument(policy?.policyDocument);
    const { Fields: stored = [], ...typed } = current;
    const edited = mergeList(
      `The index policy of ${logGroupName}`,
      { current: stored, edited: fields, loaded },
      // A policy needs a field, with a type or without
      { fewest: Object.keys(typed).length > 0 ? 0 : 1, most: MAX_INDEXED_FIELDS },
    );
    await clients.logs().send(
      new PutIndexPolicyCommand({
        logGroupIdentifier: logGroupName,
        policyDocument: JSON.stringify(edited.length > 0 ? { Fields: edited, ...typed } : typed),
      }),
    );
  }

  async function deleteIndexPolicy(logGroupName: string): Promise<void> {
    await clients.logs().send(new DeleteIndexPolicyCommand({ logGroupIdentifier: logGroupName }));
  }

  return { getFieldIndexes, putIndexPolicy, deleteIndexPolicy };
}

export type FieldIndexesService = ReturnType<typeof createFieldIndexesService>;
