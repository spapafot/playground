import {
  CreateRoleCommand,
  DeletePolicyCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  DetachRolePolicyCommand,
  IAMClient,
  ListAttachedRolePoliciesCommand,
  ListRolePoliciesCommand,
  paginateListRoles,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import https from 'node:https';
import type { IncomingHttpHeaders } from 'node:http';
import { loadConfig } from '../../config.js';
import { type BaseClientConfig, ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { liveApp, uniqueName } from '../../test/live-emulator.js';

const NAME_PREFIX = 'lc-lam';
const INLINE_POLICY_NAME = 'live-test';
const POLL_INTERVAL_MS = 250;
const DEFAULT_DEADLINE_MS = 20_000;
export const LIVE_TEST_TIMEOUT_MS = 120_000;

interface LiveFunctionOptions {
  runtime?: string;
  /** The file the starter code of the runtime has, replaced by this content. */
  code?: string;
  /** Merged into the POST /functions body. */
  settings?: Record<string, unknown>;
  /** Lets the API create a role with basic Lambda permissions, as "Create function" does. */
  newRole?: boolean;
}

/**
 * Creates functions and other resources through the API for one live test file and removes them
 * again in reverse order. Every function shares one role that may call any service, so a test
 * does not fail on a permission it is not about.
 */
export function createLambdaLiveContext() {
  const app = liveApp();
  const connection = new EmulatorConnection(loadConfig());
  const clients = new ClientFactory(loadConfig(), connection);
  const iam = clients.provider('lambda-live-iam', (config) => new IAMClient(config));
  const cleanups: (() => Promise<unknown>)[] = [];
  let rolePromise: Promise<string> | undefined;

  async function send<T = unknown>(
    path: string,
    method = 'GET',
    body?: unknown,
  ): Promise<{ status: number; body: T }> {
    const response = await app.request(`/api${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as T };
  }

  /** Sends and fails the test with the API's message when the request is refused. */
  async function expectOk<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const response = await send<T>(path, method, body);
    if (response.status >= 300) {
      throw new Error(`${method} ${path}: ${response.status} ${JSON.stringify(response.body)}`);
    }
    return response.body;
  }

  /** A role that the given services can assume and that allows every action. */
  async function createRole(...services: string[]): Promise<string> {
    const roleName = uniqueName(NAME_PREFIX);
    const { Role: role } = await iam().send(
      new CreateRoleCommand({
        RoleName: roleName,
        AssumeRolePolicyDocument: JSON.stringify({
          Version: '2012-10-17',
          Statement: [
            { Effect: 'Allow', Principal: { Service: services }, Action: 'sts:AssumeRole' },
          ],
        }),
      }),
    );
    await iam().send(
      new PutRolePolicyCommand({
        RoleName: roleName,
        PolicyName: INLINE_POLICY_NAME,
        PolicyDocument: JSON.stringify({
          Version: '2012-10-17',
          Statement: [{ Effect: 'Allow', Action: '*', Resource: '*' }],
        }),
      }),
    );
    cleanups.push(async () => {
      // The API may have added policies of its own, for example for a destination
      const { PolicyNames: policyNames = [] } = await iam().send(
        new ListRolePoliciesCommand({ RoleName: roleName }),
      );
      for (const policyName of policyNames) {
        await iam().send(
          new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: policyName }),
        );
      }
      await iam().send(new DeleteRoleCommand({ RoleName: roleName }));
    });
    return role?.Arn ?? '';
  }

  /** Removes a role "Create function" made, with its own policies and the ones added later. */
  async function deleteCreatedRole(roleArn: string): Promise<void> {
    const roleName = roleArn.slice(roleArn.lastIndexOf('/') + 1);
    const { PolicyNames: inline = [] } = await iam().send(
      new ListRolePoliciesCommand({ RoleName: roleName }),
    );
    for (const policyName of inline) {
      await iam().send(new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: policyName }));
    }
    const { AttachedPolicies: attached = [] } = await iam().send(
      new ListAttachedRolePoliciesCommand({ RoleName: roleName }),
    );
    for (const { PolicyArn: policyArn } of attached) {
      await iam().send(new DetachRolePolicyCommand({ RoleName: roleName, PolicyArn: policyArn }));
      // AWS managed policies can't be deleted, and the role may only use one
      if (!policyArn?.startsWith('arn:aws:iam::aws:')) {
        await iam().send(new DeletePolicyCommand({ PolicyArn: policyArn }));
      }
    }
    await iam().send(new DeleteRoleCommand({ RoleName: roleName }));
  }

  /** Removes the roles that the API made for a resource of this name with "Create a new role". */
  async function deleteRolesOf(resourceName: string): Promise<void> {
    for await (const { Roles: roles = [] } of paginateListRoles({ client: iam() }, {})) {
      for (const { RoleName: roleName = '', Arn: roleArn = '' } of roles) {
        if (roleName.startsWith(`${resourceName}-role-`)) await deleteCreatedRole(roleArn);
      }
    }
  }

  function functionRole(): Promise<string> {
    rolePromise ??= createRole('lambda.amazonaws.com');
    return rolePromise;
  }

  async function createFunction(options: LiveFunctionOptions = {}): Promise<string> {
    const functionName = uniqueName(NAME_PREFIX);
    const runtime = options.runtime ?? 'nodejs22.x';
    const roleArn = options.newRole ? undefined : await functionRole();
    cleanups.push(async () => {
      await send(`/lambda/functions/${functionName}`, 'DELETE');
      const logGroup = encodeURIComponent(`/aws/lambda/${functionName}`);
      await send(`/cloudwatch/log-groups/${logGroup}`, 'DELETE');
    });
    const created = await expectOk<{ function: { role: string } }>('/lambda/functions', 'POST', {
      functionName,
      runtime,
      architecture: 'x86_64',
      executionRole: roleArn ? { type: 'existing', roleArn } : { type: 'create' },
      ...options.settings,
    });
    if (!roleArn) cleanups.push(() => deleteCreatedRole(created.function.role));
    if (options.code !== undefined) {
      const path = runtime.startsWith('python') ? 'lambda_function.py' : 'index.mjs';
      await expectOk(`/lambda/functions/${functionName}/code`, 'PUT', {
        files: [{ path, content: options.code }],
      });
    }
    return functionName;
  }

  /** Polls until the check answers something other than undefined, false or null. */
  async function waitFor<T>(
    what: string,
    check: () => Promise<T | undefined | null | false>,
    deadlineMs = DEFAULT_DEADLINE_MS,
  ): Promise<T> {
    const deadline = Date.now() + deadlineMs;
    for (;;) {
      const result = await check();
      if (result) return result;
      if (Date.now() >= deadline) throw new Error(`Gave up waiting for ${what}`);
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
  }

  /** Calls a function URL as a client outside the console does, trusting the emulator's CA. */
  function callUrl(
    url: string,
    headers: Record<string, string> = {},
  ): Promise<{ status: number; headers: IncomingHttpHeaders; body: string }> {
    return new Promise((resolve, reject) => {
      const request = https.get(
        url,
        { agent: connection.getSession().httpsAgent, headers },
        (response) => {
          let body = '';
          response.setEncoding('utf8');
          response.on('data', (chunk: string) => (body += chunk));
          response.on('end', () =>
            resolve({ status: response.statusCode ?? 0, headers: response.headers, body }),
          );
        },
      );
      request.on('error', reject);
    });
  }

  async function cleanUp(): Promise<void> {
    for (const remove of cleanups.reverse()) await remove().catch(() => undefined);
  }

  return {
    app,
    send,
    expectOk,
    createRole,
    deleteRolesOf,
    createFunction,
    waitFor,
    callUrl,
    cleanUp,
    uniqueName: () => uniqueName(NAME_PREFIX),
    /** Registers the removal of something the test made itself. */
    onCleanUp: (remove: () => Promise<unknown>) => cleanups.push(remove),
    /** An SDK client for the arrangement of a test, under a key no module uses. */
    client: <Client extends { destroy: () => void }>(
      key: string,
      create: (config: BaseClientConfig) => Client,
    ): Client => clients.provider(`lambda-live-${key}`, create)(),
  };
}
