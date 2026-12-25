import {
  DeleteDataProtectionPolicyCommand,
  GetDataProtectionPolicyCommand,
  PutDataProtectionPolicyCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { assertLoadedPolicy } from '../../shared/loaded-state.js';
import { type LogSettingsClients, describeLogGroup, toIsoTime } from './log-settings-clients.js';

const MANAGED_IDENTIFIER_PREFIX = 'arn:aws:dataprotection::aws:data-identifier/';
const POLICY_NAME = 'data-protection-policy';
const POLICY_VERSION = '2021-06-01';

/**
 * The managed data identifiers the emulator detects and masks. A policy may name others, but
 * the emulator finds nothing for them, so Playground offers only these.
 */
export const MANAGED_DATA_IDENTIFIERS = ['EmailAddress', 'IpAddress', 'CreditCardNumber'] as const;
export type ManagedDataIdentifier = (typeof MANAGED_DATA_IDENTIFIERS)[number];

export interface DataProtectionPolicyInput {
  dataIdentifiers: ManagedDataIdentifier[];
  /** The log group the audit findings go to; null sends them nowhere. */
  auditLogGroupName: string | null;
}

export interface DataProtectionPolicy {
  /** Identifier names without their ARN prefix, as the policy lists them. */
  dataIdentifiers: string[];
  auditLogGroupName: string | null;
  lastUpdatedTime: string | null;
  /** The whole policy document, pretty-printed. */
  document: string;
}

interface PolicyStatement {
  Sid?: string;
  DataIdentifier?: string[];
  Operation?: {
    Audit?: { FindingsDestination?: { CloudWatchLogs?: { LogGroup?: string } } };
    Deidentify?: unknown;
  };
}

interface PolicyDocument {
  Statement?: PolicyStatement[];
}

function identifierName(identifier: string): string {
  return identifier.startsWith(MANAGED_IDENTIFIER_PREFIX)
    ? identifier.slice(MANAGED_IDENTIFIER_PREFIX.length)
    : identifier;
}

/** The document the console writes: an audit statement and a mask statement on the same data. */
export function buildPolicyDocument(input: DataProtectionPolicyInput): string {
  const identifiers = input.dataIdentifiers.map((name) => `${MANAGED_IDENTIFIER_PREFIX}${name}`);
  const findingsDestination = input.auditLogGroupName
    ? { CloudWatchLogs: { LogGroup: input.auditLogGroupName } }
    : {};
  return JSON.stringify({
    Name: POLICY_NAME,
    Description: '',
    Version: POLICY_VERSION,
    Statement: [
      {
        Sid: 'audit-policy',
        DataIdentifier: identifiers,
        Operation: { Audit: { FindingsDestination: findingsDestination } },
      },
      {
        Sid: 'redact-policy',
        DataIdentifier: identifiers,
        Operation: { Deidentify: { MaskConfig: {} } },
      },
    ],
  });
}

function isOfferedIdentifier(identifier: string): boolean {
  return MANAGED_DATA_IDENTIFIERS.some((name) => identifier === MANAGED_IDENTIFIER_PREFIX + name);
}

/**
 * The stored document with the identifiers that the form offers and the log group for findings as
 * chosen. Other managed identifiers, custom ones, the other destinations and the texts stay.
 */
export function editPolicyDocument(document: string, input: DataProtectionPolicyInput): string {
  const policy = JSON.parse(document) as PolicyDocument;
  const chosen = input.dataIdentifiers.map((name) => `${MANAGED_IDENTIFIER_PREFIX}${name}`);
  for (const statement of policy.Statement ?? []) {
    const stored = statement.DataIdentifier ?? [];
    const kept = stored.filter((name) => !isOfferedIdentifier(name) || chosen.includes(name));
    statement.DataIdentifier = [...new Set([...kept, ...chosen])];
    const audit = statement.Operation?.Audit;
    if (!audit) continue;
    const { CloudWatchLogs: logs, ...others } = audit.FindingsDestination ?? {};
    audit.FindingsDestination = input.auditLogGroupName
      ? { ...others, CloudWatchLogs: { ...logs, LogGroup: input.auditLogGroupName } }
      : others;
  }
  return JSON.stringify(policy);
}

/** Reads the parts the form edits; a document it cannot read still shows as text. */
export function readPolicyDocument(
  document: string,
): Pick<DataProtectionPolicy, 'dataIdentifiers' | 'auditLogGroupName'> {
  try {
    const parsed = JSON.parse(document) as PolicyDocument;
    const statements = Array.isArray(parsed.Statement) ? parsed.Statement : [];
    const audit = statements.find((statement) => statement.Operation?.Audit);
    const identifiers = new Set(
      statements.flatMap((statement) => statement.DataIdentifier ?? []).map(identifierName),
    );
    return {
      dataIdentifiers: [...identifiers],
      auditLogGroupName:
        audit?.Operation?.Audit?.FindingsDestination?.CloudWatchLogs?.LogGroup ?? null,
    };
  } catch {
    return { dataIdentifiers: [], auditLogGroupName: null };
  }
}

function prettyJson(document: string): string {
  try {
    return JSON.stringify(JSON.parse(document), null, 2);
  } catch {
    return document;
  }
}

export function createDataProtectionService(clients: LogSettingsClients) {
  /** GetDataProtectionPolicy answers an empty document for a group without a policy. */
  async function getPolicy(logGroupName: string): Promise<DataProtectionPolicy | null> {
    await describeLogGroup(clients.logs(), logGroupName);
    const response = await clients
      .logs()
      .send(new GetDataProtectionPolicyCommand({ logGroupIdentifier: logGroupName }));
    if (!response.policyDocument) return null;
    return {
      ...readPolicyDocument(response.policyDocument),
      lastUpdatedTime: toIsoTime(response.lastUpdatedTime),
      document: prettyJson(response.policyDocument),
    };
  }

  /**
   * Creates the policy, or edits the stored one. `loaded` is the document that the form was opened
   * with, null for none: a policy that changed since then is not overwritten.
   */
  async function putPolicy(
    logGroupName: string,
    input: DataProtectionPolicyInput,
    loaded?: string | null,
  ): Promise<DataProtectionPolicy> {
    const current = (await getPolicy(logGroupName))?.document ?? null;
    assertLoadedPolicy(`The data protection policy of ${logGroupName}`, loaded, current);
    if (input.auditLogGroupName) {
      await describeLogGroup(clients.logs(), input.auditLogGroupName);
    }
    await clients.logs().send(
      new PutDataProtectionPolicyCommand({
        logGroupIdentifier: logGroupName,
        policyDocument:
          current === null ? buildPolicyDocument(input) : editPolicyDocument(current, input),
      }),
    );
    const policy = await getPolicy(logGroupName);
    if (!policy) throw new Error(`The data protection policy of ${logGroupName} was not saved.`);
    return policy;
  }

  async function deletePolicy(logGroupName: string): Promise<void> {
    await clients
      .logs()
      .send(new DeleteDataProtectionPolicyCommand({ logGroupIdentifier: logGroupName }));
  }

  return { getPolicy, putPolicy, deletePolicy };
}

export type DataProtectionService = ReturnType<typeof createDataProtectionService>;
