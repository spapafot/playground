import {
  DeleteRolePolicyCommand,
  GetRolePolicyCommand,
  type IAMClient,
  NoSuchEntityException,
  paginateListRolePolicies,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import type { OnFailure } from '../../shared/with-rollback.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { parseS3Uri } from '../tools/tools-format.js';
import { findBrowsersWithRole, findHarnessesWithRole } from './role-usage.js';

/** What a role that a form makes must be allowed to do. */
export interface RolePermissions {
  /** For a browser that records sessions: the role may write under this S3 location. */
  recordingS3Uri?: string;
  /** For a harness: the role may read these skills in Amazon S3. */
  skillS3Uris?: string[];
}

interface PermissionKind {
  /** Its own policies, so that recordings and skills never overwrite each other. */
  policyName: string;
  action: string;
  urisOf: (permissions: RolePermissions) => string[];
  /** The locations that the browsers or harnesses of a role use. */
  readUsedUris: (context: AgentCoreContext, roleName: string) => Promise<string[]>;
}

interface PolicyStatement {
  Effect?: string;
  Action?: string | string[];
  Resource?: string | string[];
  Condition?: unknown;
}

async function readRecordingUris(context: AgentCoreContext, roleName: string): Promise<string[]> {
  const browsers = await findBrowsersWithRole(context, roleName);
  return browsers.flatMap(({ recording }) =>
    recording?.enabled ? [`s3://${recording.bucket ?? ''}/${recording.prefix ?? ''}`] : [],
  );
}

async function readSkillUris(context: AgentCoreContext, roleName: string): Promise<string[]> {
  const harnesses = await findHarnessesWithRole(context, roleName);
  return harnesses.flatMap(({ skills }) =>
    skills.flatMap((skill) => (skill.type === 'S3' ? [skill.uri] : [])),
  );
}

/**
 * Only what the emulator checks: since release 1.0.1341 it refuses a recording browser whose role
 * lacks s3:PutObject, and an invocation whose role lacks s3:GetObject for a skill. It runs the
 * Lambda hooks of a harness without asking for lambda:InvokeFunction.
 */
const PERMISSION_KINDS: PermissionKind[] = [
  {
    policyName: 'AgentCoreBrowserRecordingWrite',
    action: 's3:PutObject',
    urisOf: ({ recordingS3Uri }) => (recordingS3Uri ? [recordingS3Uri] : []),
    readUsedUris: readRecordingUris,
  },
  {
    policyName: 'AgentCoreHarnessSkillRead',
    action: 's3:GetObject',
    urisOf: ({ skillS3Uris = [] }) => skillS3Uris,
    readUsedUris: readSkillUris,
  },
];

/** The objects under an S3 URI, as the resource of a permission. */
function objectsArn(uri: string): string {
  const { bucket, prefix } = parseS3Uri(uri);
  return `arn:aws:s3:::${bucket}/${prefix}*`;
}

// IAM refuses a policy whose text has a character above U+00FF, which object keys can have
const REFUSED_BY_IAM = /[\u0100-\uffff]/g;

function toPolicyDocument(action: string, resources: string[]): string {
  const statement = { Effect: 'Allow', Action: action, Resource: resources };
  return JSON.stringify({ Version: '2012-10-17', Statement: [statement] }).replace(
    REFUSED_BY_IAM,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

function toList<Item>(value: Item | Item[] | undefined): Item[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

/**
 * The resources on which an inline policy allows the action. A policy that cannot be read, or a
 * statement with a condition, allows nothing that a save can rely on.
 */
function allowedResources(encodedPolicy: string, action: string): string[] {
  try {
    const policy = JSON.parse(decodeURIComponent(encodedPolicy)) as {
      Statement?: PolicyStatement | PolicyStatement[];
    };
    return toList(policy.Statement)
      .filter(
        ({ Effect, Action, Condition }) =>
          Effect === 'Allow' && !Condition && toList(Action).includes(action),
      )
      .flatMap(({ Resource }) => toList(Resource));
  } catch {
    return [];
  }
}

/** Whether `allowed` holds all of `wanted`, which ends with the only wildcard it has. */
function covers(allowed: string, wanted: string): boolean {
  if (allowed === wanted) return true;
  const prefix = allowed.slice(0, -1);
  return allowed.endsWith('*') && !/[*?$]/.test(prefix) && wanted.startsWith(prefix);
}

/** Null when the role or the policy does not exist. */
async function readPolicy(
  iam: IAMClient,
  roleName: string,
  policyName: string,
): Promise<string | null> {
  try {
    const { PolicyDocument } = await iam.send(
      new GetRolePolicyCommand({ RoleName: roleName, PolicyName: policyName }),
    );
    return PolicyDocument ?? null;
  } catch (error) {
    if (error instanceof NoSuchEntityException) return null;
    throw error;
  }
}

async function readInlinePolicies(iam: IAMClient, roleName: string): Promise<string[]> {
  const policies: string[] = [];
  for await (const page of paginateListRolePolicies({ client: iam }, { RoleName: roleName })) {
    for (const policyName of page.PolicyNames ?? []) {
      policies.push((await readPolicy(iam, roleName, policyName)) ?? '');
    }
  }
  return policies;
}

/**
 * Lets the role do what a save needs and its policies do not allow yet. Each save writes policies
 * of its own, named after `permissionId`: no save can overwrite what another one or
 * somebody in IAM wrote, and a refused save can take back exactly what it added.
 */
export async function addPermissions(
  iam: IAMClient,
  roleName: string,
  permissions: RolePermissions,
  {
    permissionId,
    isNewRole,
    onFailure,
  }: { permissionId: string; isNewRole: boolean; onFailure: OnFailure },
): Promise<void> {
  const needed = PERMISSION_KINDS.filter(({ urisOf }) => urisOf(permissions).length > 0);
  if (needed.length === 0) return;
  const storedPolicies = isNewRole ? [] : await readInlinePolicies(iam, roleName);
  for (const { policyName, action, urisOf } of needed) {
    const allowed = storedPolicies.flatMap((policy) => allowedResources(policy, action));
    const missing = [...new Set(urisOf(permissions).map(objectsArn))].filter(
      (wanted) => !allowed.some((resource) => covers(resource, wanted)),
    );
    if (missing.length === 0) continue;
    const policy = { RoleName: roleName, PolicyName: `${policyName}-${permissionId}` };
    await iam.send(
      new PutRolePolicyCommand({ ...policy, PolicyDocument: toPolicyDocument(action, missing) }),
    );
    onFailure(() => iam.send(new DeleteRolePolicyCommand(policy)));
  }
}

/**
 * Takes back what a refused save added to a role that was there before. A permission that a
 * browser or a harness relies on stays: another save with this role found it there and added none.
 */
export async function takeBackPermissions(
  context: AgentCoreContext,
  roleName: string,
  permissionId: string,
): Promise<void> {
  const iam = context.iam();
  for (const { policyName, action, readUsedUris } of PERMISSION_KINDS) {
    const PolicyName = `${policyName}-${permissionId}`;
    const policy = await readPolicy(iam, roleName, PolicyName);
    if (policy === null) continue;
    const added = allowedResources(policy, action);
    const used = (await readUsedUris(context, roleName)).map(objectsArn);
    if (used.some((resource) => added.some((allowed) => covers(allowed, resource)))) continue;
    await iam.send(new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName }));
  }
}
