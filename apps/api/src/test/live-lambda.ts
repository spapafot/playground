import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  IAMClient,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import {
  CreateFunctionCommand,
  DeleteFunctionCommand,
  GetFunctionConfigurationCommand,
  GetPolicyCommand,
  LambdaClient,
} from '@aws-sdk/client-lambda';
import { strToU8, zipSync } from 'fflate';
import { loadConfig } from '../config.js';
import { ClientFactory } from '../emulator/client-factory.js';
import { EmulatorConnection } from '../emulator/connection.js';
import type { liveApp } from './live-emulator.js';

/** Creating a function, waiting for it and polling its logs takes longer than vitest's default. */
export const LAMBDA_LIVE_TEST_TIMEOUT_MS = 60_000;

const ACTIVE_POLL_ATTEMPTS = 40;
const LOG_POLL_ATTEMPTS = 40;
const POLL_INTERVAL_MS = 250;
const LOGS_POLICY_NAME = 'logs';
// Since release 1.0.1111 CreateFunction needs a role that exists and trusts Lambda
const LAMBDA_TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' },
  ],
});
// The emulator writes a function's output to CloudWatch Logs only when its role allows it
const LOGS_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Effect: 'Allow',
      Action: ['logs:CreateLogGroup', 'logs:CreateLogStream', 'logs:PutLogEvents'],
      Resource: '*',
    },
  ],
});
const HANDLER_SOURCE =
  'export const handler = async (event) => { console.log(JSON.stringify(event)); return {}; };\n';

type LiveApp = ReturnType<typeof liveApp>;

export interface LiveLambdaHelpers {
  /** A function that logs every event it gets, with a role of the same name. Returns its ARN. */
  createLoggingFunction: (functionName: string) => Promise<string>;
  /** Deletes the function, its role and its log group, ignoring parts that are already gone. */
  deleteLoggingFunction: (functionName: string) => Promise<void>;
  /** Function output reaches CloudWatch Logs shortly after the invocation, not with it. */
  waitForLogMessage: (functionName: string, text: string) => Promise<boolean>;
  functionStatementIds: (functionName: string) => Promise<string[]>;
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function logGroupPath(functionName: string): string {
  return `/api/cloudwatch/log-groups/${encodeURIComponent(`/aws/lambda/${functionName}`)}`;
}

/**
 * Helpers for live tests that check another service delivers to a Lambda function. The
 * function's logs are read through the app, so the CloudWatch routes are exercised too.
 */
export function createLiveLambdaHelpers(app: LiveApp): LiveLambdaHelpers {
  const config = loadConfig();
  const clientFactory = new ClientFactory(config, new EmulatorConnection(config));
  const getIamClient = clientFactory.provider('live-lambda-iam', (base) => new IAMClient(base));
  const getLambdaClient = clientFactory.provider('live-lambda', (base) => new LambdaClient(base));

  async function createLoggingFunction(functionName: string): Promise<string> {
    const { Role: role } = await getIamClient().send(
      new CreateRoleCommand({
        RoleName: functionName,
        AssumeRolePolicyDocument: LAMBDA_TRUST_POLICY,
      }),
    );
    await getIamClient().send(
      new PutRolePolicyCommand({
        RoleName: functionName,
        PolicyName: LOGS_POLICY_NAME,
        PolicyDocument: LOGS_POLICY,
      }),
    );
    const created = await getLambdaClient().send(
      new CreateFunctionCommand({
        FunctionName: functionName,
        Runtime: 'nodejs22.x',
        Role: role?.Arn,
        Handler: 'index.handler',
        Code: { ZipFile: zipSync({ 'index.mjs': strToU8(HANDLER_SOURCE) }) },
      }),
    );
    for (let attempt = 0; attempt < ACTIVE_POLL_ATTEMPTS; attempt += 1) {
      const configuration = await getLambdaClient().send(
        new GetFunctionConfigurationCommand({ FunctionName: functionName }),
      );
      if (configuration.State === 'Active') return created.FunctionArn ?? '';
      await wait(POLL_INTERVAL_MS);
    }
    throw new Error(`Function ${functionName} did not become active`);
  }

  async function deleteLoggingFunction(functionName: string): Promise<void> {
    await getLambdaClient()
      .send(new DeleteFunctionCommand({ FunctionName: functionName }))
      .catch(() => undefined);
    await getIamClient()
      .send(new DeleteRolePolicyCommand({ RoleName: functionName, PolicyName: LOGS_POLICY_NAME }))
      .catch(() => undefined);
    await getIamClient()
      .send(new DeleteRoleCommand({ RoleName: functionName }))
      .catch(() => undefined);
    await app.request(logGroupPath(functionName), { method: 'DELETE' });
  }

  async function waitForLogMessage(functionName: string, text: string): Promise<boolean> {
    for (let attempt = 0; attempt < LOG_POLL_ATTEMPTS; attempt += 1) {
      const response = await app.request(`${logGroupPath(functionName)}/events`);
      if (response.ok) {
        const { events } = (await response.json()) as { events: Array<{ message: string }> };
        if (events.some((event) => event.message.includes(text))) return true;
      }
      await wait(POLL_INTERVAL_MS);
    }
    return false;
  }

  async function functionStatementIds(functionName: string): Promise<string[]> {
    const { Policy: policy } = await getLambdaClient().send(
      new GetPolicyCommand({ FunctionName: functionName }),
    );
    const statements = (JSON.parse(policy ?? '{}') as { Statement?: Array<{ Sid: string }> })
      .Statement;
    return (statements ?? []).map((statement) => statement.Sid);
  }

  return { createLoggingFunction, deleteLoggingFunction, waitForLogMessage, functionStatementIds };
}
