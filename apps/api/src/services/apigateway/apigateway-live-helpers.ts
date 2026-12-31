import type { IncomingHttpHeaders } from 'node:http';
import https from 'node:https';
import { ACMClient, DeleteCertificateCommand, ImportCertificateCommand } from '@aws-sdk/client-acm';
import {
  BedrockAgentCoreControlClient,
  CreateGatewayCommand,
  DeleteGatewayCommand,
  DeleteWorkloadIdentityCommand,
  GetGatewayCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import {
  CreateFunctionCommand,
  DeleteFunctionCommand,
  GetFunctionConfigurationCommand,
  LambdaClient,
} from '@aws-sdk/client-lambda';
import {
  CreateVpcEndpointCommand,
  DeleteVpcEndpointsCommand,
  DescribeVpcsCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import {
  CloudWatchLogsClient,
  DeleteLogGroupCommand,
  FilterLogEventsCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import {
  AdminCreateUserCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
  CreateUserPoolClientCommand,
  CreateUserPoolCommand,
  DeleteUserPoolCommand,
  InitiateAuthCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  IAMClient,
  ListRolePoliciesCommand,
} from '@aws-sdk/client-iam';
import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  CreateWebACLCommand,
  DeleteWebACLCommand,
  GetWebACLCommand,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';
import { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import { ApiGatewayV2Client } from '@aws-sdk/client-apigatewayv2';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { strToU8, zipSync } from 'fflate';
import { expect } from 'vitest';
import { loadConfig } from '../../config.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { liveApp } from '../../test/live-emulator.js';
import {
  createTestDomainCertificate,
  type TestDomainCertificate,
} from './domain-names/test-domain-certificate.js';

/** Live and smoke resources of this service start with this prefix. */
export const LIVE_NAME_PREFIX = 'lc-apigw';
const LAMBDA_TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' },
  ],
});
const API_GATEWAY_TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Effect: 'Allow',
      Principal: { Service: 'apigateway.amazonaws.com' },
      Action: 'sts:AssumeRole',
    },
  ],
});
const RUNTIME = 'nodejs22.x';
const ACTIVE_POLL_ATTEMPTS = 20;
const ACTIVE_POLL_INTERVAL_MS = 250;

export interface InvokeResponse {
  status: number;
  body: string;
  headers: IncomingHttpHeaders;
}

export const app = liveApp();
const config = loadConfig();
// Read lazily: the session files are missing when the emulator is down and the tests skip
const connection = new EmulatorConnection(config);

function clientConfig() {
  const session = connection.getSession();
  return {
    endpoint: config.emulatorEndpoint,
    region: config.region,
    credentials: session.credentials,
    requestHandler: new NodeHttpHandler({ httpsAgent: session.httpsAgent }),
  };
}

/** For settings that Playground does not offer, which a save has to keep. */
export function restSdkClient(): APIGatewayClient {
  return new APIGatewayClient(clientConfig());
}

export function httpSdkClient(): ApiGatewayV2Client {
  return new ApiGatewayV2Client(clientConfig());
}

export function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export async function readJson<T>(response: Response, expectedStatus: number): Promise<T> {
  const text = await response.text();
  expect(response.status, text).toBe(expectedStatus);
  return JSON.parse(text) as T;
}

export async function expectStatus(response: Response, expectedStatus: number): Promise<void> {
  expect(response.status, await response.text()).toBe(expectedStatus);
}

/** The agent that trusts the emulator's CA, for calls the SDK does not make. */
export function emulatorHttpsAgent(): https.Agent {
  return connection.getSession().httpsAgent;
}

/** A server certificate to trust instead of the emulator's CA, and the name it is for. */
export interface TrustedServer {
  certificate: string;
  serverName: string;
}

/** A real call to a deployed API, from this machine, trusting the emulator's CA. */
export function invokeDeployedApi(
  url: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    trustedServer?: TrustedServer;
    /** The certificate a mutual TLS domain name asks the caller for. */
    clientCertificate?: TestDomainCertificate;
  } = {},
): Promise<InvokeResponse> {
  const { trustedServer, clientCertificate } = options;
  const agent = trustedServer
    ? new https.Agent({
        ca: trustedServer.certificate,
        servername: trustedServer.serverName,
        cert: clientCertificate?.certificate,
        key: clientCertificate?.privateKey,
      })
    : emulatorHttpsAgent();
  return new Promise((resolve, reject) => {
    const request = https.request(
      url,
      {
        method: options.method ?? 'GET',
        agent,
        headers: options.headers,
      },
      (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => (body += chunk));
        response.on('end', () =>
          resolve({ status: response.statusCode ?? 0, body, headers: response.headers }),
        );
      },
    );
    request.on('error', reject);
    request.end(options.body);
  });
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** A Node.js function with one index.mjs, and the role it runs as; delete both afterwards. */
export async function createTestFunction(
  name: string,
  source: string,
): Promise<{ functionArn: string; remove: () => Promise<void> }> {
  const iam = new IAMClient(clientConfig());
  const lambda = new LambdaClient(clientConfig());
  const roleName = `${name}-role`;
  const { Role } = await iam.send(
    new CreateRoleCommand({ RoleName: roleName, AssumeRolePolicyDocument: LAMBDA_TRUST_POLICY }),
  );
  const created = await lambda.send(
    new CreateFunctionCommand({
      FunctionName: name,
      Runtime: RUNTIME,
      Role: Role?.Arn,
      Handler: 'index.handler',
      Code: { ZipFile: zipSync({ 'index.mjs': strToU8(source) }) },
    }),
  );
  for (let attempt = 0; attempt < ACTIVE_POLL_ATTEMPTS; attempt += 1) {
    const configuration = await lambda.send(
      new GetFunctionConfigurationCommand({ FunctionName: name }),
    );
    if (configuration.State === 'Active') break;
    await wait(ACTIVE_POLL_INTERVAL_MS);
  }
  return {
    functionArn: created.FunctionArn ?? '',
    remove: async () => {
      await lambda.send(new DeleteFunctionCommand({ FunctionName: name })).catch(() => undefined);
      await iam.send(new DeleteRoleCommand({ RoleName: roleName })).catch(() => undefined);
    },
  };
}

/** A role API Gateway may assume, as the account's CloudWatch Logs role needs; delete it afterwards. */
export async function createApigatewayRole(
  name: string,
): Promise<{ roleArn: string; remove: () => Promise<void> }> {
  const iam = new IAMClient(clientConfig());
  const { Role } = await iam.send(
    new CreateRoleCommand({ RoleName: name, AssumeRolePolicyDocument: API_GATEWAY_TRUST_POLICY }),
  );
  return { roleArn: Role?.Arn ?? '', remove: () => removeRole(name) };
}

/** A web ACL that blocks every request, so that a call shows whether it is on. */
export async function createBlockingWebAcl(
  name: string,
): Promise<{ webAclArn: string; deleteWebAcl: () => Promise<void> }> {
  const waf = new WAFV2Client(clientConfig());
  const { Summary } = await waf.send(
    new CreateWebACLCommand({
      Name: name,
      Scope: 'REGIONAL',
      DefaultAction: { Block: {} },
      VisibilityConfig: {
        SampledRequestsEnabled: false,
        CloudWatchMetricsEnabled: false,
        MetricName: name,
      },
    }),
  );
  const webAcl = { Name: name, Id: Summary?.Id ?? '', Scope: 'REGIONAL' } as const;
  return {
    webAclArn: Summary?.ARN ?? '',
    deleteWebAcl: async () => {
      const { LockToken } = await waf.send(new GetWebACLCommand(webAcl));
      await waf.send(new DeleteWebACLCommand({ ...webAcl, LockToken }));
    },
  };
}

/** Deletes a role with its inline policies; a role that is gone already is fine. */
export async function removeRole(name: string): Promise<void> {
  const iam = new IAMClient(clientConfig());
  try {
    const { PolicyNames = [] } = await iam.send(new ListRolePoliciesCommand({ RoleName: name }));
    for (const policyName of PolicyNames) {
      await iam.send(new DeleteRolePolicyCommand({ RoleName: name, PolicyName: policyName }));
    }
    await iam.send(new DeleteRoleCommand({ RoleName: name }));
  } catch {
    // Already deleted, or never made because the test failed earlier
  }
}

/** Deletes a log group that a test made API Gateway write; a missing group is fine. */
export async function removeLogGroup(logGroupName: string): Promise<void> {
  const logs = new CloudWatchLogsClient(clientConfig());
  await logs.send(new DeleteLogGroupCommand({ logGroupName })).catch(() => undefined);
}

const CERTIFICATE_DELETE_ATTEMPTS = 20;
const CERTIFICATE_DELETE_INTERVAL_MS = 250;

export interface TestCertificate extends TrustedServer {
  arn: string;
  /** The certificate with its key, which can also sign client certificates. */
  authority: TestDomainCertificate;
  /** Deletes the certificate once the domain names that used it are gone. */
  remove: () => Promise<void>;
}

/** A self-signed certificate for serverName, imported into ACM, where it is issued at once. */
export async function importTestCertificate(serverName: string): Promise<TestCertificate> {
  const acm = new ACMClient(clientConfig());
  const authority = createTestDomainCertificate(serverName);
  const { certificate, privateKey } = authority;
  const { CertificateArn: arn = '' } = await acm.send(
    new ImportCertificateCommand({
      Certificate: Buffer.from(certificate),
      PrivateKey: Buffer.from(privateKey),
    }),
  );
  async function remove(): Promise<void> {
    // ACM still counts a deleted domain name as a user for a moment
    for (let attempt = 0; attempt < CERTIFICATE_DELETE_ATTEMPTS; attempt += 1) {
      try {
        await acm.send(new DeleteCertificateCommand({ CertificateArn: arn }));
        return;
      } catch (error) {
        if ((error as Error).name !== 'ResourceInUseException') return;
        await wait(CERTIFICATE_DELETE_INTERVAL_MS);
      }
    }
  }
  return { arn, certificate, serverName, authority, remove };
}

/** A bucket holding one PEM truststore for mutual TLS, and its s3:// URI; delete it afterwards. */
export async function createTestTruststore(
  bucketName: string,
  pem: string,
): Promise<{ uri: string; remove: () => Promise<void> }> {
  const s3 = new S3Client({ ...clientConfig(), forcePathStyle: true });
  const key = 'truststore.pem';
  await s3.send(new CreateBucketCommand({ Bucket: bucketName }));
  await s3.send(new PutObjectCommand({ Bucket: bucketName, Key: key, Body: pem }));
  async function remove(): Promise<void> {
    await s3.send(new DeleteObjectCommand({ Bucket: bucketName, Key: key }));
    await s3.send(new DeleteBucketCommand({ Bucket: bucketName }));
  }
  return { uri: `s3://${bucketName}/${key}`, remove };
}

/** An interface endpoint of execute-api in the default VPC, as private domain names need. */
export async function createExecuteApiEndpoint(): Promise<{
  id: string;
  remove: () => Promise<void>;
}> {
  const ec2 = new EC2Client(clientConfig());
  const { Vpcs = [] } = await ec2.send(
    new DescribeVpcsCommand({ Filters: [{ Name: 'is-default', Values: ['true'] }] }),
  );
  const { VpcEndpoint } = await ec2.send(
    new CreateVpcEndpointCommand({
      VpcId: Vpcs[0]?.VpcId,
      ServiceName: `com.amazonaws.${config.region}.execute-api`,
      VpcEndpointType: 'Interface',
    }),
  );
  const id = VpcEndpoint?.VpcEndpointId ?? '';
  return {
    id,
    remove: async () => {
      await ec2
        .send(new DeleteVpcEndpointsCommand({ VpcEndpointIds: [id] }))
        .catch(() => undefined);
    },
  };
}

const LOG_POLL_ATTEMPTS = 20;
const LOG_POLL_INTERVAL_MS = 250;

/** The messages of a log group, waiting a little for the first ones to arrive. */
export async function readLogMessages(logGroupName: string): Promise<string[]> {
  const logs = new CloudWatchLogsClient(clientConfig());
  for (let attempt = 0; attempt < LOG_POLL_ATTEMPTS; attempt += 1) {
    const { events = [] } = await logs
      .send(new FilterLogEventsCommand({ logGroupName }))
      .catch(() => ({ events: [] }));
    if (events.length > 0) return events.map((event) => event.message ?? '');
    await wait(LOG_POLL_INTERVAL_MS);
  }
  return [];
}

const TEST_USER = 'lc-apigw-user';
const TEST_PASSWORD = 'Lc-apigw-Passw0rd!';

export interface CognitoLogin {
  /** The JWT issuer URL of the pool, as API Gateway expects it. */
  issuer: string;
  clientId: string;
  accessToken: string;
  remove: () => Promise<void>;
}

/** A user pool with one app client and one signed-in user; delete the pool afterwards. */
export async function createCognitoLogin(poolName: string): Promise<CognitoLogin> {
  const cognito = new CognitoIdentityProviderClient(clientConfig());
  const { UserPool } = await cognito.send(new CreateUserPoolCommand({ PoolName: poolName }));
  const userPoolId = UserPool?.Id ?? '';
  const { UserPoolClient } = await cognito.send(
    new CreateUserPoolClientCommand({
      UserPoolId: userPoolId,
      ClientName: poolName,
      ExplicitAuthFlows: ['ALLOW_USER_PASSWORD_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
    }),
  );
  const clientId = UserPoolClient?.ClientId ?? '';
  await cognito.send(
    new AdminCreateUserCommand({
      UserPoolId: userPoolId,
      Username: TEST_USER,
      TemporaryPassword: TEST_PASSWORD,
      MessageAction: 'SUPPRESS',
    }),
  );
  await cognito.send(
    new AdminSetUserPasswordCommand({
      UserPoolId: userPoolId,
      Username: TEST_USER,
      Password: TEST_PASSWORD,
      Permanent: true,
    }),
  );
  const { AuthenticationResult } = await cognito.send(
    new InitiateAuthCommand({
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: clientId,
      AuthParameters: { USERNAME: TEST_USER, PASSWORD: TEST_PASSWORD },
    }),
  );
  return {
    issuer: `https://cognito-idp.${config.region}.amazonaws.com/${userPoolId}`,
    clientId,
    accessToken: AuthenticationResult?.AccessToken ?? '',
    remove: async () => {
      await cognito
        .send(new DeleteUserPoolCommand({ UserPoolId: userPoolId }))
        .catch(() => undefined);
    },
  };
}

/** An MCP gateway without inbound auth, ready for targets; delete it after its targets. */
export async function createTestGateway(
  name: string,
): Promise<{ gatewayId: string; remove: () => Promise<void> }> {
  const agentCore = new BedrockAgentCoreControlClient(clientConfig());
  const role = await createApigatewayRole(`${name}-role`);
  const created = await agentCore.send(
    new CreateGatewayCommand({
      name,
      roleArn: role.roleArn,
      protocolType: 'MCP',
      authorizerType: 'NONE',
    }),
  );
  const gatewayId = created.gatewayId ?? '';
  for (let attempt = 0; attempt < ACTIVE_POLL_ATTEMPTS; attempt += 1) {
    const gateway = await agentCore.send(new GetGatewayCommand({ gatewayIdentifier: gatewayId }));
    if (gateway.status !== 'CREATING') break;
    await wait(ACTIVE_POLL_INTERVAL_MS);
  }
  return {
    gatewayId,
    remove: async () => {
      await agentCore
        .send(new DeleteGatewayCommand({ gatewayIdentifier: gatewayId }))
        .catch(() => undefined);
      // The emulator keeps the workload identity of a deleted gateway, named after the gateway's ID
      await agentCore
        .send(new DeleteWorkloadIdentityCommand({ name: gatewayId }))
        .catch(() => undefined);
      await role.remove();
    },
  };
}
