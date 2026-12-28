import {
  BedrockAgentCoreControlClient,
  ConflictException,
  CreateAgentRuntimeCommand,
  CreateAgentRuntimeEndpointCommand,
  DeleteAgentRuntimeCommand,
  DeleteAgentRuntimeEndpointCommand,
  GetAgentRuntimeCommand,
  type GetAgentRuntimeCommandOutput,
  GetAgentRuntimeEndpointCommand,
  GetCapacityProviderCommand,
  ListAgentRuntimeEndpointsCommand,
  ListAgentRuntimesCommand,
  ListAgentRuntimeVersionsCommand,
  ResourceNotFoundException,
  UpdateAgentRuntimeCommand,
  UpdateAgentRuntimeEndpointCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createRuntimeRoutes } from './routes.js';

const controlMock = mockClient(BedrockAgentCoreControlClient);
const routes = withApiErrors(createRuntimeRoutes(createTestAgentCoreContext()));

const RUNTIME_NAME = 'lc_agentcore_runtime_agent';
const RUNTIME_ID = `${RUNTIME_NAME}-gbg23dp0qt`;
const RUNTIME_ARN = `arn:aws:bedrock-agentcore:us-east-1:000000000000:runtime/${RUNTIME_ID}`;
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-agentcore-runtime-role';
const IMAGE_URI = '000000000000.dkr.ecr.us-east-1.amazonaws.com/lc-agentcore-runtime-app:v1';
const DISCOVERY_URL = 'https://idp.example.com/.well-known/openid-configuration';
const WORKLOAD_ARN =
  'arn:aws:bedrock-agentcore:us-east-1:000000000000:workload-identity-directory/default/workload-identity/x';
const ENDPOINT_NAME = 'lc_agentcore_runtime_live';
const ENDPOINT_ARN = `${RUNTIME_ARN}/runtime-endpoint/${ENDPOINT_NAME}`;
const CREATED_AT = new Date('2026-11-20T20:53:43.809Z');
const UPDATED_AT = new Date('2026-11-20T20:55:12.757Z');

const RUNTIME_RESPONSE = {
  agentRuntimeArn: RUNTIME_ARN,
  agentRuntimeName: RUNTIME_NAME,
  agentRuntimeId: RUNTIME_ID,
  agentRuntimeVersion: '1',
  createdAt: CREATED_AT,
  lastUpdatedAt: CREATED_AT,
  roleArn: ROLE_ARN,
  status: 'READY' as const,
  lifecycleConfiguration: { idleRuntimeSessionTimeout: 900, maxLifetime: 28800 },
  networkConfiguration: { networkMode: 'PUBLIC' as const },
  platformVersion: 'V1',
  protocolConfiguration: { serverProtocol: 'MCP' as const },
  description: 'Answers questions',
  environmentVariables: { MODEL: 'haiku' },
  workloadIdentityDetails: { workloadIdentityArn: WORKLOAD_ARN },
  agentRuntimeArtifact: { containerConfiguration: { containerUri: IMAGE_URI } },
};

const RUNTIME_DTO = {
  id: RUNTIME_ID,
  arn: RUNTIME_ARN,
  name: RUNTIME_NAME,
  version: '1',
  description: 'Answers questions',
  status: 'READY',
  updatedAt: CREATED_AT.toISOString(),
  createdAt: CREATED_AT.toISOString(),
  failureReason: null,
  roleArn: ROLE_ARN,
  containerUri: IMAGE_URI,
  code: null,
  networkMode: 'PUBLIC',
  vpc: null,
  platformVersion: 'V1',
  serverProtocol: 'MCP',
  serverPort: null,
  serverPath: null,
  allowedPorts: [],
  fileSystems: [],
  jwt: null,
  environmentVariables: { MODEL: 'haiku' },
  workloadIdentityArn: WORKLOAD_ARN,
  idleSessionTimeoutSeconds: 900,
  maxLifetimeSeconds: 28800,
  capacityProviderArn: null,
};

const ENDPOINT_RESPONSE = {
  id: `${ENDPOINT_NAME}-6aiodoc1pk`,
  name: ENDPOINT_NAME,
  agentRuntimeEndpointArn: ENDPOINT_ARN,
  agentRuntimeArn: RUNTIME_ARN,
  status: 'READY' as const,
  liveVersion: '1',
  targetVersion: '1',
  description: 'Production',
  createdAt: CREATED_AT,
  lastUpdatedAt: UPDATED_AT,
};

const ENDPOINT_DTO = {
  id: `${ENDPOINT_NAME}-6aiodoc1pk`,
  name: ENDPOINT_NAME,
  arn: ENDPOINT_ARN,
  status: 'READY',
  liveVersion: '1',
  targetVersion: '1',
  description: 'Production',
  failureReason: null,
  createdAt: CREATED_AT.toISOString(),
  updatedAt: UPDATED_AT.toISOString(),
};

const CODE_SOURCE = {
  type: 'CODE',
  bucket: 'lc-code',
  key: 'agent.zip',
  runtime: 'PYTHON_3_13',
  entryPoint: ['main.py'],
};
const CAPACITY_PROVIDER_ARN =
  'arn:aws:bedrock-agentcore:us-east-1:000000000000:capacity-provider/lc_gpu-abcdefghij';
const CAPACITY_PROVIDER_GONE =
  'Capacity provider lc_gpu-abcdefghij does not exist any more. Nothing was saved.';
const S3_FILES_ARN =
  'arn:aws:s3files:us-east-1:000000000000:file-system/fs-0123456789abcdef0/access-point/fsap-0123456789abcdef0';
const EFS_ARN =
  'arn:aws:elasticfilesystem:us-east-1:000000000000:access-point/fsap-0123456789abcdef0';
const GATEWAY_ARN = 'arn:aws:bedrock-agentcore:us-east-1:000000000000:gateway/lc-gw-abcdefghij';
const UNLIMITED_AUTHORIZER = { type: 'CUSTOM_JWT', discoveryUrl: DISCOVERY_URL };

const CONFIGURATION = {
  description: 'Answers questions',
  source: { type: 'CONTAINER', containerUri: IMAGE_URI },
  roleArn: ROLE_ARN,
  network: { mode: 'PUBLIC' },
  serverProtocol: 'MCP',
  environmentVariables: { MODEL: 'haiku' },
};

function notFound(message: string): ResourceNotFoundException {
  return new ResourceNotFoundException({ message, $metadata: { httpStatusCode: 404 } });
}

function conflict(message: string): ConflictException {
  return new ConflictException({ message, $metadata: { httpStatusCode: 409 } });
}

beforeEach(() => {
  controlMock.reset();
  controlMock.on(GetCapacityProviderCommand).resolves({ status: 'READY' });
});

describe('AgentCore runtime routes', () => {
  describe('agent runtimes', () => {
    it('should list every page of agent runtimes with an empty description as null', async () => {
      // Arrange
      controlMock
        .on(ListAgentRuntimesCommand)
        .resolvesOnce({
          agentRuntimes: [
            {
              agentRuntimeArn: RUNTIME_ARN,
              agentRuntimeId: RUNTIME_ID,
              agentRuntimeName: RUNTIME_NAME,
              agentRuntimeVersion: '3',
              description: '',
              lastUpdatedAt: UPDATED_AT,
              status: 'UPDATING',
            },
          ],
          nextToken: 'page-2',
        })
        .resolvesOnce({ agentRuntimes: [] });

      // Act
      const response = await callRoute(routes, '/agent-runtimes');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          agentRuntimes: [
            {
              id: RUNTIME_ID,
              arn: RUNTIME_ARN,
              name: RUNTIME_NAME,
              version: '3',
              description: null,
              status: 'UPDATING',
              updatedAt: UPDATED_AT.toISOString(),
            },
          ],
        },
      });
      const calls = controlMock.commandCalls(ListAgentRuntimesCommand);
      expect(calls.map((call) => call.args[0].input.nextToken)).toEqual([undefined, 'page-2']);
    });

    it('should list the versions of every page, the latest first', async () => {
      // Arrange
      const version = (agentRuntimeVersion: string) => ({
        agentRuntimeArn: RUNTIME_ARN,
        agentRuntimeId: RUNTIME_ID,
        agentRuntimeName: RUNTIME_NAME,
        agentRuntimeVersion,
        description: '',
        lastUpdatedAt: UPDATED_AT,
        status: 'READY' as const,
      });
      controlMock
        .on(ListAgentRuntimeVersionsCommand)
        .resolvesOnce({ agentRuntimes: [version('2'), version('9')], nextToken: 'page-2' })
        .resolvesOnce({ agentRuntimes: [version('10')] });

      // Act
      const response = await callRoute(routes, `/agent-runtimes/${RUNTIME_ID}/versions`);

      // Assert
      const { versions } = response.body as { versions: { version: string }[] };
      expect(response.status).toBe(200);
      expect(versions.map((entry) => entry.version)).toEqual(['10', '9', '2']);
      expect(
        controlMock.commandCalls(ListAgentRuntimeVersionsCommand).map((call) => call.args[0].input),
      ).toEqual([
        { agentRuntimeId: RUNTIME_ID, nextToken: undefined },
        { agentRuntimeId: RUNTIME_ID, nextToken: 'page-2' },
      ]);
    });

    it('should create a container runtime and answer 201 with its first version', async () => {
      // Arrange
      controlMock.on(CreateAgentRuntimeCommand).resolves({
        agentRuntimeArn: RUNTIME_ARN,
        agentRuntimeId: RUNTIME_ID,
        agentRuntimeVersion: '1',
        createdAt: CREATED_AT,
        status: 'CREATING',
      });
      controlMock.on(GetAgentRuntimeCommand).resolves(RUNTIME_RESPONSE);

      // Act
      const response = await callRoute(routes, '/agent-runtimes', 'POST', {
        name: RUNTIME_NAME,
        ...CONFIGURATION,
      });

      // Assert
      expect(response).toEqual({ status: 201, body: { agentRuntime: RUNTIME_DTO } });
      expect(controlMock.commandCalls(CreateAgentRuntimeCommand)[0]?.args[0].input).toEqual({
        agentRuntimeName: RUNTIME_NAME,
        description: 'Answers questions',
        agentRuntimeArtifact: { containerConfiguration: { containerUri: IMAGE_URI } },
        roleArn: ROLE_ARN,
        networkConfiguration: { networkMode: 'PUBLIC' },
        protocolConfiguration: { serverProtocol: 'MCP' },
        environmentVariables: { MODEL: 'haiku' },
      });
      expect(controlMock.commandCalls(GetAgentRuntimeCommand)[0]?.args[0].input).toEqual({
        agentRuntimeId: RUNTIME_ID,
        agentRuntimeVersion: undefined,
      });
    });

    it('should default to HTTP and a public network and leave out empty optional members', async () => {
      // Arrange
      controlMock.on(CreateAgentRuntimeCommand).resolves({ agentRuntimeId: RUNTIME_ID });
      controlMock.on(GetAgentRuntimeCommand).resolves(RUNTIME_RESPONSE);

      // Act
      const response = await callRoute(routes, '/agent-runtimes', 'POST', {
        name: RUNTIME_NAME,
        description: '',
        source: { type: 'CONTAINER', containerUri: IMAGE_URI },
        roleArn: ROLE_ARN,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(controlMock.commandCalls(CreateAgentRuntimeCommand)[0]?.args[0].input).toMatchObject({
        description: undefined,
        networkConfiguration: { networkMode: 'PUBLIC' },
        protocolConfiguration: { serverProtocol: 'HTTP' },
        environmentVariables: undefined,
        authorizerConfiguration: undefined,
        lifecycleConfiguration: undefined,
      });
    });

    it('should create an agent from code, in a VPC, with a JWT authorizer and its own times', async () => {
      // Arrange
      controlMock.on(CreateAgentRuntimeCommand).resolves({ agentRuntimeId: RUNTIME_ID });
      controlMock.on(GetAgentRuntimeCommand).resolves(RUNTIME_RESPONSE);

      // Act
      const response = await callRoute(routes, '/agent-runtimes', 'POST', {
        name: RUNTIME_NAME,
        roleArn: ROLE_ARN,
        source: CODE_SOURCE,
        network: { mode: 'VPC', subnetIds: ['subnet-1'], securityGroupIds: ['sg-1'] },
        authorizer: { type: 'CUSTOM_JWT', discoveryUrl: DISCOVERY_URL, allowedScopes: ['read'] },
        idleSessionTimeoutSeconds: 300,
        maxLifetimeSeconds: 3600,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(controlMock.commandCalls(CreateAgentRuntimeCommand)[0]?.args[0].input).toMatchObject({
        agentRuntimeArtifact: {
          codeConfiguration: {
            code: { s3: { bucket: 'lc-code', prefix: 'agent.zip', versionId: undefined } },
            runtime: 'PYTHON_3_13',
            entryPoint: ['main.py'],
          },
        },
        networkConfiguration: {
          networkMode: 'VPC',
          networkModeConfig: { subnets: ['subnet-1'], securityGroups: ['sg-1'] },
        },
        authorizerConfiguration: {
          customJWTAuthorizer: { discoveryUrl: DISCOVERY_URL, allowedScopes: ['read'] },
        },
        lifecycleConfiguration: { idleRuntimeSessionTimeout: 300, maxLifetime: 3600 },
      });
    });

    it('should create an agent with its own port, remote access, file systems and gateways', async () => {
      // Arrange
      controlMock.on(CreateAgentRuntimeCommand).resolves({ agentRuntimeId: RUNTIME_ID });
      controlMock.on(GetAgentRuntimeCommand).resolves(RUNTIME_RESPONSE);

      // Act
      const response = await callRoute(routes, '/agent-runtimes', 'POST', {
        name: RUNTIME_NAME,
        ...CONFIGURATION,
        platformVersion: 'V2',
        serverPort: 8090,
        serverPath: '/run',
        allowedPorts: [
          { from: 8090, to: 8090 },
          { from: 9000, to: 9010 },
        ],
        fileSystems: [
          { type: 'SESSION_STORAGE', mountPath: '/mnt/session' },
          { type: 'S3_BUCKET', mountPath: '/mnt/data', source: 'lc-data', prefix: 'in/' },
          { type: 'S3_FILES', mountPath: '/mnt/files', source: S3_FILES_ARN },
          { type: 'EFS', mountPath: '/mnt/efs', source: EFS_ARN },
        ],
        authorizer: {
          ...UNLIMITED_AUTHORIZER,
          allowedGateways: [GATEWAY_ARN, 'lc-identity'],
          customClaims: [
            { name: 'groups', valueType: 'STRING_ARRAY', operator: 'CONTAINS_ANY', values: ['a'] },
          ],
        },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(controlMock.commandCalls(CreateAgentRuntimeCommand)[0]?.args[0].input).toMatchObject({
        platformVersion: 'V2',
        protocolConfiguration: { serverProtocol: 'MCP', port: 8090, path: '/run' },
        allowedPorts: [{ port: 8090 }, { portRange: { from: 9000, to: 9010 } }],
        filesystemConfigurations: [
          { sessionStorage: { mountPath: '/mnt/session' } },
          { s3BucketMount: { mountPath: '/mnt/data', bucket: 'lc-data', prefix: 'in/' } },
          { s3FilesAccessPoint: { mountPath: '/mnt/files', accessPointArn: S3_FILES_ARN } },
          { efsAccessPoint: { mountPath: '/mnt/efs', accessPointArn: EFS_ARN } },
        ],
        authorizerConfiguration: {
          customJWTAuthorizer: {
            allowedWorkloadConfiguration: {
              hostingEnvironments: [{ arn: GATEWAY_ARN }],
              workloadIdentities: ['lc-identity'],
            },
            customClaims: [
              {
                inboundTokenClaimName: 'groups',
                authorizingClaimMatchValue: { claimMatchValue: { matchValueStringList: ['a'] } },
              },
            ],
          },
        },
      });
    });

    it.each([
      ['a name with a hyphen', { name: 'lc-agentcore-runtime' }],
      ['a name that starts with a digit', { name: '1agent' }],
      ['a name of 49 characters', { name: `a${'b'.repeat(48)}` }],
      [
        'an image outside ECR',
        { source: { type: 'CONTAINER', containerUri: 'docker.io/library/nginx:latest' } },
      ],
      ['code without an entry point', { source: { ...CODE_SOURCE, entryPoint: [] } }],
      [
        'an entry point of three parts',
        { source: { ...CODE_SOURCE, entryPoint: ['a', 'b', 'c'] } },
      ],
      ['an authorizer that limits nothing', { authorizer: UNLIMITED_AUTHORIZER }],
      ['an idle timeout under a minute', { idleSessionTimeoutSeconds: 59 }],
      ['a lifetime over 14 days', { maxLifetimeSeconds: 1_209_601 }],
      ['the port that AgentCore uses itself', { serverPort: 8443 }],
      ['a path without a slash', { serverPath: 'run' }],
      ['a range with the reserved port', { allowedPorts: [{ from: 8000, to: 9000 }] }],
      [
        'ports that overlap',
        {
          allowedPorts: [
            { from: 9000, to: 9010 },
            { from: 9010, to: 9010 },
          ],
        },
      ],
      [
        'two session storages',
        {
          fileSystems: [
            { type: 'SESSION_STORAGE', mountPath: '/mnt/a' },
            { type: 'SESSION_STORAGE', mountPath: '/mnt/b' },
          ],
        },
      ],
      [
        'one mount path for two file systems',
        {
          fileSystems: [
            { type: 'S3_BUCKET', mountPath: '/mnt/a', source: 'lc-a' },
            { type: 'S3_BUCKET', mountPath: '/mnt/a/', source: 'lc-b' },
          ],
        },
      ],
      [
        'a bucket mount without a bucket',
        { fileSystems: [{ type: 'S3_BUCKET', mountPath: '/mnt/a' }] },
      ],
      ['a role that is not an IAM role ARN', { roleArn: 'lc-agentcore-runtime-role' }],
      [
        'a VPC without subnets',
        { network: { mode: 'VPC', subnetIds: [], securityGroupIds: ['sg-1'] } },
      ],
      ['an unknown protocol', { serverProtocol: 'GRPC' }],
      ['an empty environment variable name', { environmentVariables: { '': 'x' } }],
    ])('should refuse %s without calling AgentCore', async (_case, override) => {
      // Act
      const response = await callRoute(routes, '/agent-runtimes', 'POST', {
        name: RUNTIME_NAME,
        ...CONFIGURATION,
        ...override,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(controlMock.commandCalls(CreateAgentRuntimeCommand)).toHaveLength(0);
    });

    it('should accept a public ECR image', async () => {
      // Arrange
      controlMock.on(CreateAgentRuntimeCommand).resolves({ agentRuntimeId: RUNTIME_ID });
      controlMock.on(GetAgentRuntimeCommand).resolves(RUNTIME_RESPONSE);

      // Act
      const response = await callRoute(routes, '/agent-runtimes', 'POST', {
        name: RUNTIME_NAME,
        ...CONFIGURATION,
        source: { type: 'CONTAINER', containerUri: 'public.ecr.aws/lc/agent:latest' },
      });

      // Assert
      expect(response.status).toBe(201);
    });

    it('should create no agent on a capacity provider that is gone', async () => {
      controlMock.on(GetCapacityProviderCommand).rejects(notFound('No capacity provider found'));
      const response = await callRoute(routes, '/agent-runtimes', 'POST', {
        ...CONFIGURATION,
        name: RUNTIME_NAME,
        capacityProviderArn: CAPACITY_PROVIDER_ARN,
      });
      expect(response.status).toBe(400);
      expect(response.body?.error).toMatchObject({ message: CAPACITY_PROVIDER_GONE });
      expect(controlMock.commandCalls(CreateAgentRuntimeCommand)).toHaveLength(0);
    });

    it('should answer 409 for a name that is taken', async () => {
      // Arrange
      controlMock
        .on(CreateAgentRuntimeCommand)
        .rejects(conflict(`an agent runtime named ${RUNTIME_NAME} already exists`));

      // Act
      const response = await callRoute(routes, '/agent-runtimes', 'POST', {
        name: RUNTIME_NAME,
        ...CONFIGURATION,
      });

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: { code: 'ConflictException' } });
    });

    it('should read the version asked for', async () => {
      // Arrange
      controlMock.on(GetAgentRuntimeCommand).resolves(RUNTIME_RESPONSE);

      // Act
      const response = await callRoute(routes, `/agent-runtimes/${RUNTIME_ID}?version=1`);

      // Assert
      expect(response).toEqual({ status: 200, body: { agentRuntime: RUNTIME_DTO } });
      expect(controlMock.commandCalls(GetAgentRuntimeCommand)[0]?.args[0].input).toEqual({
        agentRuntimeId: RUNTIME_ID,
        agentRuntimeVersion: '1',
      });
    });

    it('should refuse a version that is not a number', async () => {
      // Act
      const response = await callRoute(routes, `/agent-runtimes/${RUNTIME_ID}?version=latest`);

      // Assert
      expect(response.status).toBe(400);
      expect(controlMock.commandCalls(GetAgentRuntimeCommand)).toHaveLength(0);
    });

    it('should map a code artifact and a runtime without lifecycle to null values', async () => {
      // Arrange
      controlMock.on(GetAgentRuntimeCommand).resolves({
        agentRuntimeArn: RUNTIME_ARN,
        agentRuntimeName: RUNTIME_NAME,
        agentRuntimeId: RUNTIME_ID,
        agentRuntimeVersion: '2',
        createdAt: CREATED_AT,
        lastUpdatedAt: UPDATED_AT,
        roleArn: ROLE_ARN,
        status: 'UPDATE_FAILED',
        failureReason: 'Image not found',
        lifecycleConfiguration: undefined,
        agentRuntimeArtifact: {
          codeConfiguration: {
            code: { s3: { bucket: 'lc', prefix: 'agent.zip' } },
            runtime: 'PYTHON_3_12',
            entryPoint: ['main.py'],
          },
        },
      });

      // Act
      const response = await callRoute(routes, `/agent-runtimes/${RUNTIME_ID}`);

      // Assert
      expect(response.body?.agentRuntime).toMatchObject({
        status: 'UPDATE_FAILED',
        failureReason: 'Image not found',
        containerUri: null,
        networkMode: null,
        serverProtocol: null,
        environmentVariables: {},
        workloadIdentityArn: null,
        idleSessionTimeoutSeconds: null,
        maxLifetimeSeconds: null,
        capacityProviderArn: null,
      });
    });

    it('should answer 404 for a runtime that does not exist', async () => {
      // Arrange
      controlMock.on(GetAgentRuntimeCommand).rejects(notFound('Agent not found!'));

      // Act
      const response = await callRoute(routes, '/agent-runtimes/missing-abcdefghij');

      // Assert
      expect(response.status).toBe(404);
    });

    describe('when a new version is saved', () => {
      /** Settings that the update form does not have. */
      const OTHER_SETTINGS = {
        authorizerConfiguration: {
          customJWTAuthorizer: { discoveryUrl: DISCOVERY_URL, allowedScopes: ['read'] },
        },
        requestHeaderConfiguration: { requestHeaderAllowlist: ['Authorization'] },
        lifecycleConfiguration: { idleRuntimeSessionTimeout: 300, maxLifetime: 3600 },
        metadataConfiguration: { requireMMDSV2: true },
        filesystemConfigurations: [{ sessionStorage: { mountPath: '/mnt/data' } }],
        platformVersion: 'V1',
      };
      const networkConfiguration = {
        networkMode: 'VPC' as const,
        networkModeConfig: { subnets: ['subnet-1'], securityGroups: ['sg-1'] },
      };
      const updatePath = `/agent-runtimes/${RUNTIME_ID}`;

      function mockCurrent(changes: Partial<GetAgentRuntimeCommandOutput> = {}): void {
        controlMock.on(UpdateAgentRuntimeCommand).resolves({});
        controlMock.on(GetAgentRuntimeCommand).resolves({
          ...RUNTIME_RESPONSE,
          ...OTHER_SETTINGS,
          networkConfiguration,
          failureReason: '',
          $metadata: {},
          ...changes,
        });
      }

      function sentUpdate() {
        return controlMock.commandCalls(UpdateAgentRuntimeCommand)[0]?.args[0].input;
      }

      it('should change the image and keep every other setting of the version', async () => {
        // Arrange
        mockCurrent();
        const containerUri = IMAGE_URI.replace(':v1', ':v2');

        // Act
        const response = await callRoute(routes, updatePath, 'PATCH', {
          source: { type: 'CONTAINER', containerUri },
          loaded: { source: { containerUri: IMAGE_URI, code: null } },
        });

        // Assert
        expect(response.status).toBe(200);
        expect(response.body?.agentRuntime).toMatchObject({ id: RUNTIME_ID });
        expect(sentUpdate()).toEqual({
          ...OTHER_SETTINGS,
          networkConfiguration,
          agentRuntimeId: RUNTIME_ID,
          description: 'Answers questions',
          agentRuntimeArtifact: { containerConfiguration: { containerUri } },
          roleArn: ROLE_ARN,
          protocolConfiguration: { serverProtocol: 'MCP' },
          environmentVariables: { MODEL: 'haiku' },
        });
      });

      it('should keep a code artifact when only the protocol changes', async () => {
        // Arrange
        const agentRuntimeArtifact = {
          codeConfiguration: {
            code: { s3: { bucket: 'lc-code', prefix: 'agent.zip' } },
            runtime: 'PYTHON_3_13' as const,
            entryPoint: ['main.py'],
          },
        };
        mockCurrent({ agentRuntimeArtifact });

        // Act
        await callRoute(routes, updatePath, 'PATCH', { serverProtocol: 'A2A' });

        // Assert
        expect(sentUpdate()).toMatchObject({
          agentRuntimeArtifact,
          protocolConfiguration: { serverProtocol: 'A2A' },
        });
      });

      it('should change single variables and keep those that were added elsewhere', async () => {
        // Arrange
        mockCurrent({ environmentVariables: { MODEL: 'haiku', OLD: '1', ELSEWHERE: 'yes' } });

        // Act
        await callRoute(routes, updatePath, 'PATCH', {
          environmentVariables: { set: { MODEL: 'sonnet' }, remove: ['OLD', 'GONE'] },
        });

        // Assert
        expect(sentUpdate()?.environmentVariables).toEqual({ MODEL: 'sonnet', ELSEWHERE: 'yes' });
      });

      it('should clear the description, leave the VPC and remove the last variable', async () => {
        // Arrange
        mockCurrent();

        // Act
        await callRoute(routes, updatePath, 'PATCH', {
          description: '',
          network: { mode: 'PUBLIC' },
          environmentVariables: { remove: ['MODEL'] },
        });

        // Assert
        expect(sentUpdate()).toMatchObject({
          description: undefined,
          networkConfiguration: { networkMode: 'PUBLIC' },
          environmentVariables: undefined,
        });
        expect(sentUpdate()?.networkConfiguration).toEqual({ networkMode: 'PUBLIC' });
      });

      it('should change one time, the claims stay with a new authorizer, and so does the VPC', async () => {
        // Arrange
        const customClaims = [
          {
            inboundTokenClaimName: 'team',
            inboundTokenClaimValueType: 'STRING' as const,
            authorizingClaimMatchValue: {
              claimMatchValue: { matchValueString: 'support' },
              claimMatchOperator: 'EQUALS' as const,
            },
          },
        ];
        mockCurrent({
          authorizerConfiguration: {
            customJWTAuthorizer: {
              discoveryUrl: DISCOVERY_URL,
              allowedScopes: ['read'],
              customClaims,
            },
          },
        });

        // Act
        await callRoute(routes, updatePath, 'PATCH', {
          idleSessionTimeoutSeconds: 120,
          authorizer: { type: 'CUSTOM_JWT', discoveryUrl: DISCOVERY_URL, allowedClients: ['app'] },
        });

        // Assert
        expect(sentUpdate()).toMatchObject({
          networkConfiguration,
          lifecycleConfiguration: { idleRuntimeSessionTimeout: 120, maxLifetime: 3600 },
          authorizerConfiguration: {
            customJWTAuthorizer: {
              discoveryUrl: DISCOVERY_URL,
              allowedScopes: undefined,
              allowedClients: ['app'],
              customClaims,
            },
          },
        });
      });

      it('should change the port alone and add a file system without losing the stored ones', async () => {
        // Arrange
        const stored = {
          s3BucketMount: { bucket: 'lc-data', mountPath: '/mnt/data', s3BucketRegion: 'us-west-2' },
        };
        const loaded = {
          type: 'S3_BUCKET',
          mountPath: '/mnt/data',
          source: 'lc-data',
          prefix: null,
        };
        mockCurrent({
          platformVersion: 'V2',
          protocolConfiguration: { serverProtocol: 'A2A', port: 9001, path: '/agent' },
          allowedPorts: [{ port: 9001 }],
          filesystemConfigurations: [stored],
        });

        // Act
        const saved = await callRoute(routes, updatePath, 'PATCH', {
          serverPort: null,
          fileSystems: [loaded, { type: 'SESSION_STORAGE', mountPath: '/mnt/session' }],
          loaded: { fileSystems: [loaded] },
        });

        // Assert
        expect(saved.status).toBe(200);
        expect(sentUpdate()).toMatchObject({
          platformVersion: 'V2',
          protocolConfiguration: { serverProtocol: 'A2A', port: undefined, path: '/agent' },
          allowedPorts: [{ port: 9001 }],
          filesystemConfigurations: [stored, { sessionStorage: { mountPath: '/mnt/session' } }],
        });
      });

      it('should name HTTP with the new port of an agent that was stored without a protocol', async () => {
        mockCurrent({ protocolConfiguration: undefined });

        const saved = await callRoute(routes, updatePath, 'PATCH', { serverPort: 9000 });

        expect(saved.status).toBe(200);
        expect(sentUpdate()?.protocolConfiguration).toEqual({ serverProtocol: 'HTTP', port: 9000 });
      });

      it('should refuse file systems and ports that were changed since the page loaded them', async () => {
        // Arrange
        mockCurrent({
          allowedPorts: [{ port: 9001 }],
          filesystemConfigurations: [{ sessionStorage: { mountPath: '/mnt/session' } }],
        });

        // Act
        const fileSystems = await callRoute(routes, updatePath, 'PATCH', {
          fileSystems: [],
          loaded: { fileSystems: [] },
        });
        const allowedPorts = await callRoute(routes, updatePath, 'PATCH', {
          allowedPorts: [],
          loaded: { allowedPorts: [] },
        });

        // Assert
        expect(fileSystems.status).toBe(409);
        expect(allowedPorts.status).toBe(409);
        expect(controlMock.commandCalls(UpdateAgentRuntimeCommand)).toHaveLength(0);
      });

      it('should refuse an idle time that is longer than the stored lifetime', async () => {
        // Arrange: the stored lifetime is 3600 seconds
        mockCurrent();

        // Act
        const response = await callRoute(routes, updatePath, 'PATCH', {
          idleSessionTimeoutSeconds: 3601,
          loaded: {
            sessionTimes: { idleSessionTimeoutSeconds: 300, maxLifetimeSeconds: 3600 },
          },
        });

        // Assert
        expect(response.status).toBe(400);
        expect(response.body?.error).toMatchObject({
          message: 'The idle session timeout cannot be longer than the maximum lifetime.',
        });
        expect(sentUpdate()).toBeUndefined();
      });

      it('should save a variable that was removed elsewhere, as its new value was typed', async () => {
        mockCurrent({ environmentVariables: { STAGE: 'dev' } });
        const response = await callRoute(routes, updatePath, 'PATCH', {
          environmentVariables: { set: { MODEL: 'sonnet' } },
        });
        expect(response.status).toBe(200);
        expect(sentUpdate()?.environmentVariables).toEqual({ STAGE: 'dev', MODEL: 'sonnet' });
      });

      it('should change the capacity provider and keep its privilege mode', async () => {
        // Arrange
        const operatingSystemConfiguration = { linux: { privilegeMode: 'PRIVILEGED' as const } };
        mockCurrent({
          capacityProviderConfiguration: {
            capacityProviderArn: CAPACITY_PROVIDER_ARN,
            operatingSystemConfiguration,
          },
        });
        const capacityProviderArn = CAPACITY_PROVIDER_ARN.replace('lc_gpu', 'lc_arm');

        // Act
        const response = await callRoute(routes, updatePath, 'PATCH', {
          capacityProviderArn,
          loaded: { capacityProviderArn: CAPACITY_PROVIDER_ARN },
        });

        // Assert
        expect(response.status).toBe(200);
        expect(sentUpdate()).toMatchObject({
          ...OTHER_SETTINGS,
          capacityProviderConfiguration: { capacityProviderArn, operatingSystemConfiguration },
        });
      });

      it('should refuse a new capacity provider that is gone or being deleted', async () => {
        // Arrange
        mockCurrent();
        const input = { capacityProviderArn: CAPACITY_PROVIDER_ARN };

        // Act
        controlMock.on(GetCapacityProviderCommand).rejects(notFound('No capacity provider found'));
        const gone = await callRoute(routes, updatePath, 'PATCH', input);
        controlMock.on(GetCapacityProviderCommand).resolves({ status: 'DELETING' });
        const leaving = await callRoute(routes, updatePath, 'PATCH', input);

        // Assert
        const refusal = { status: 400, body: { error: { message: CAPACITY_PROVIDER_GONE } } };
        expect(gone).toMatchObject(refusal);
        expect(leaving).toMatchObject(refusal);
        expect(sentUpdate()).toBeUndefined();
      });

      it('should save other changes of an agent whose capacity provider is gone', async () => {
        // Arrange
        const capacityProviderConfiguration = { capacityProviderArn: CAPACITY_PROVIDER_ARN };
        mockCurrent({ capacityProviderConfiguration });
        controlMock.on(GetCapacityProviderCommand).rejects(notFound('No capacity provider found'));

        // Act
        const response = await callRoute(routes, updatePath, 'PATCH', { description: 'New' });

        // Assert
        expect(response.status).toBe(200);
        expect(sentUpdate()).toMatchObject({ description: 'New', capacityProviderConfiguration });
      });

      it('should take the agent off its capacity provider', async () => {
        mockCurrent({
          capacityProviderConfiguration: { capacityProviderArn: CAPACITY_PROVIDER_ARN },
        });
        await callRoute(routes, updatePath, 'PATCH', { capacityProviderArn: null });
        expect(sentUpdate()).toMatchObject(OTHER_SETTINGS);
        expect(sentUpdate()?.capacityProviderConfiguration).toBeUndefined();
      });

      it('should refuse a capacity provider for an agent that was taken off its own', async () => {
        mockCurrent();
        const response = await callRoute(routes, updatePath, 'PATCH', {
          capacityProviderArn: CAPACITY_PROVIDER_ARN.replace('lc_gpu', 'lc_arm'),
          loaded: { capacityProviderArn: CAPACITY_PROVIDER_ARN },
        });
        expect(response.status).toBe(409);
        expect(response.body?.error).toMatchObject({ code: 'ChangedSinceOpened' });
        expect(sentUpdate()).toBeUndefined();
      });

      it('should drop the authorizer when callers sign with AWS credentials', async () => {
        // Arrange
        mockCurrent();

        // Act
        await callRoute(routes, updatePath, 'PATCH', { authorizer: { type: 'AWS_IAM' } });

        // Assert
        expect(sentUpdate()?.authorizerConfiguration).toBeUndefined();
      });

      it.each([
        [
          'source',
          { source: CODE_SOURCE, loaded: { source: { containerUri: 'old', code: null } } },
          `The source of agent ${RUNTIME_NAME} changed since you opened this page.`,
        ],
        [
          'network',
          {
            network: { mode: 'PUBLIC' },
            loaded: { network: { networkMode: 'PUBLIC', vpc: null } },
          },
          `The network of agent ${RUNTIME_NAME} changed since you opened this page.`,
        ],
        [
          'authorizer',
          { authorizer: { type: 'AWS_IAM' }, loaded: { jwt: null } },
          `The inbound authorization of agent ${RUNTIME_NAME} changed since you opened this page.`,
        ],
        [
          'idle timeout next to another lifetime',
          {
            idleSessionTimeoutSeconds: 120,
            loaded: { sessionTimes: { idleSessionTimeoutSeconds: 1, maxLifetimeSeconds: 2 } },
          },
          `The session times of agent ${RUNTIME_NAME} changed since you opened this page.`,
        ],
      ])(
        'should refuse a new %s that was built from an old one',
        async (_setting, body, message) => {
          // Arrange
          mockCurrent();

          // Act
          const response = await callRoute(routes, updatePath, 'PATCH', body);

          // Assert
          expect(response.status).toBe(409);
          expect(response.body?.error).toMatchObject({
            code: 'ChangedSinceOpened',
            message: expect.stringContaining(message) as string,
          });
          expect(controlMock.commandCalls(UpdateAgentRuntimeCommand)).toHaveLength(0);
        },
      );

      it('should answer 404 and send no update for an agent that was deleted', async () => {
        // Arrange
        controlMock.on(GetAgentRuntimeCommand).rejects(notFound('Agent not found!'));

        // Act
        const response = await callRoute(routes, updatePath, 'PATCH', { serverProtocol: 'A2A' });

        // Assert
        expect(response.status).toBe(404);
        expect(controlMock.commandCalls(UpdateAgentRuntimeCommand)).toHaveLength(0);
      });
    });

    it('should delete a runtime and answer 204', async () => {
      // Arrange
      controlMock.on(DeleteAgentRuntimeCommand).resolves({ status: 'DELETING' });

      // Act
      const response = await callRoute(routes, `/agent-runtimes/${RUNTIME_ID}`, 'DELETE');

      // Assert
      expect(response).toEqual({ status: 204, body: null });
      expect(controlMock.commandCalls(DeleteAgentRuntimeCommand)[0]?.args[0].input).toEqual({
        agentRuntimeId: RUNTIME_ID,
      });
    });

    it('should answer 409 when the runtime still has endpoints', async () => {
      // Arrange
      controlMock
        .on(DeleteAgentRuntimeCommand)
        .rejects(
          conflict(
            'This agent has endpoints that must be deleted before the agent can be removed.',
          ),
        );

      // Act
      const response = await callRoute(routes, `/agent-runtimes/${RUNTIME_ID}`, 'DELETE');

      // Assert
      expect(response).toEqual({
        status: 409,
        body: {
          error: {
            code: 'ConflictException',
            message:
              'This agent has endpoints that must be deleted before the agent can be removed.',
          },
        },
      });
    });
  });

  describe('endpoints', () => {
    const endpointsPath = `/agent-runtimes/${RUNTIME_ID}/endpoints`;

    it('should list every page of endpoints, DEFAULT included', async () => {
      // Arrange
      controlMock
        .on(ListAgentRuntimeEndpointsCommand)
        .resolvesOnce({
          runtimeEndpoints: [
            {
              ...ENDPOINT_RESPONSE,
              id: 'DEFAULT-wdws4mea02',
              name: 'DEFAULT',
              description: undefined,
              agentRuntimeEndpointArn: `${RUNTIME_ARN}/runtime-endpoint/DEFAULT`,
            },
          ],
          nextToken: 'page-2',
        })
        .resolvesOnce({ runtimeEndpoints: [ENDPOINT_RESPONSE] });

      // Act
      const response = await callRoute(routes, endpointsPath);

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        endpoints: [
          {
            ...ENDPOINT_DTO,
            id: 'DEFAULT-wdws4mea02',
            name: 'DEFAULT',
            description: null,
            arn: `${RUNTIME_ARN}/runtime-endpoint/DEFAULT`,
          },
          ENDPOINT_DTO,
        ],
      });
      const calls = controlMock.commandCalls(ListAgentRuntimeEndpointsCommand);
      expect(calls.map((call) => call.args[0].input)).toEqual([
        { agentRuntimeId: RUNTIME_ID, nextToken: undefined },
        { agentRuntimeId: RUNTIME_ID, nextToken: 'page-2' },
      ]);
    });

    it('should add an endpoint on a version and answer 201 with it', async () => {
      // Arrange
      controlMock.on(CreateAgentRuntimeEndpointCommand).resolves({
        targetVersion: '1',
        agentRuntimeEndpointArn: ENDPOINT_ARN,
        agentRuntimeArn: RUNTIME_ARN,
        status: 'CREATING',
        createdAt: CREATED_AT,
      });
      controlMock
        .on(GetAgentRuntimeEndpointCommand)
        .resolves({ ...ENDPOINT_RESPONSE, status: 'CREATING', liveVersion: undefined });

      // Act
      const response = await callRoute(routes, endpointsPath, 'POST', {
        name: ENDPOINT_NAME,
        version: '1',
        description: 'Production',
      });

      // Assert
      expect(response).toEqual({
        status: 201,
        body: { endpoint: { ...ENDPOINT_DTO, status: 'CREATING', liveVersion: null } },
      });
      expect(
        controlMock.commandCalls(CreateAgentRuntimeEndpointCommand)[0]?.args[0].input,
      ).toMatchObject({
        agentRuntimeId: RUNTIME_ID,
        name: ENDPOINT_NAME,
        agentRuntimeVersion: '1',
        description: 'Production',
      });
      expect(controlMock.commandCalls(GetAgentRuntimeEndpointCommand)[0]?.args[0].input).toEqual({
        agentRuntimeId: RUNTIME_ID,
        endpointName: ENDPOINT_NAME,
      });
    });

    it('should refuse an endpoint name with a hyphen', async () => {
      // Act
      const response = await callRoute(routes, endpointsPath, 'POST', { name: 'lc-live' });

      // Assert
      expect(response.status).toBe(400);
      expect(controlMock.commandCalls(CreateAgentRuntimeEndpointCommand)).toHaveLength(0);
    });

    it('should read one endpoint', async () => {
      // Arrange
      controlMock
        .on(GetAgentRuntimeEndpointCommand)
        .resolves({ ...ENDPOINT_RESPONSE, failureReason: 'Version 9 not found' });

      // Act
      const response = await callRoute(routes, `${endpointsPath}/${ENDPOINT_NAME}`);

      // Assert
      expect(response).toEqual({
        status: 200,
        body: { endpoint: { ...ENDPOINT_DTO, failureReason: 'Version 9 not found' } },
      });
    });

    it('should move an endpoint to another version and answer with it', async () => {
      // Arrange
      controlMock.on(UpdateAgentRuntimeEndpointCommand).resolves({ status: 'UPDATING' });
      controlMock
        .on(GetAgentRuntimeEndpointCommand)
        .resolves({ ...ENDPOINT_RESPONSE, status: 'UPDATING', targetVersion: '2' });

      // Act
      const response = await callRoute(routes, `${endpointsPath}/${ENDPOINT_NAME}`, 'PATCH', {
        version: '2',
      });

      // Assert
      expect(response.body).toEqual({
        endpoint: { ...ENDPOINT_DTO, status: 'UPDATING', targetVersion: '2' },
      });
      expect(
        controlMock.commandCalls(UpdateAgentRuntimeEndpointCommand)[0]?.args[0].input,
      ).toMatchObject({
        agentRuntimeId: RUNTIME_ID,
        endpointName: ENDPOINT_NAME,
        agentRuntimeVersion: '2',
        description: undefined,
      });
    });

    it('should change only the description, so the endpoint stays on its version', async () => {
      // Arrange
      controlMock.on(UpdateAgentRuntimeEndpointCommand).resolves({ status: 'UPDATING' });
      controlMock.on(GetAgentRuntimeEndpointCommand).resolves(ENDPOINT_RESPONSE);

      // Act
      const response = await callRoute(routes, `${endpointsPath}/${ENDPOINT_NAME}`, 'PATCH', {
        description: 'Production traffic',
      });

      // Assert
      expect(response.status).toBe(200);
      expect(controlMock.commandCalls(UpdateAgentRuntimeEndpointCommand)[0]?.args[0].input).toEqual(
        {
          agentRuntimeId: RUNTIME_ID,
          endpointName: ENDPOINT_NAME,
          agentRuntimeVersion: undefined,
          description: 'Production traffic',
        },
      );
    });

    it('should refuse an empty description, which the service cannot store', async () => {
      // Act
      const response = await callRoute(routes, `${endpointsPath}/${ENDPOINT_NAME}`, 'PATCH', {
        description: '',
      });

      // Assert
      expect(response.status).toBe(400);
    });

    it('should answer 409 while the endpoint is still being created', async () => {
      // Arrange
      controlMock
        .on(UpdateAgentRuntimeEndpointCommand)
        .rejects(conflict('The endpoint is currently being modified by another operation.'));

      // Act
      const response = await callRoute(routes, `${endpointsPath}/${ENDPOINT_NAME}`, 'PATCH', {
        version: '2',
      });

      // Assert
      expect(response.status).toBe(409);
    });

    it('should delete an endpoint and answer 204', async () => {
      // Arrange
      controlMock.on(DeleteAgentRuntimeEndpointCommand).resolves({ status: 'DELETING' });

      // Act
      const response = await callRoute(routes, `${endpointsPath}/${ENDPOINT_NAME}`, 'DELETE');

      // Assert
      expect(response).toEqual({ status: 204, body: null });
      expect(controlMock.commandCalls(DeleteAgentRuntimeEndpointCommand)[0]?.args[0].input).toEqual(
        { agentRuntimeId: RUNTIME_ID, endpointName: ENDPOINT_NAME },
      );
    });
  });
});
