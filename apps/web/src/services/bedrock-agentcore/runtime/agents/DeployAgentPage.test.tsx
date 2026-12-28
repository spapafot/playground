import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  CONTAINER_IMAGES,
  createDefaultEndpoint,
  createRuntime,
  IMAGE_URI_V2,
  JWT,
  NETWORK_ROUTES,
  ROLE_ARN,
  RUNTIME_ID,
  RUNTIME_NAME,
  SECURITY_GROUP_ID,
  SERVICE_ROLES,
  SUBNET_ID,
} from '../runtime-test-data';

const PAGE = '/bedrock-agentcore/agents/create';
const NEW_ROLE_NAME = 'lc-agentcore-runtime-new-role';
const NEW_ROLE_ARN = `arn:aws:iam::000000000000:role/${NEW_ROLE_NAME}`;

/** What the form sends when only the source and the role are filled in. */
const DEFAULT_SETTINGS = {
  network: { mode: 'PUBLIC' },
  platformVersion: 'V1',
  serverProtocol: 'HTTP',
  serverPort: null,
  serverPath: null,
  allowedPorts: [],
  fileSystems: [],
  authorizer: { type: 'AWS_IAM' },
  environmentVariables: {},
  idleSessionTimeoutSeconds: 900,
  maxLifetimeSeconds: 28800,
};

const VERSIONS = '/api/s3/buckets/lc-code/object/versions?key=agents%2Fagent.zip';
const CAPACITY_PROVIDER_ARN =
  'arn:aws:bedrock-agentcore:us-east-1:000000000000:capacity-provider/lc_gpu-abcdefghij';

function mockDeployApi() {
  const runtime = createRuntime({ version: '1', status: 'CREATING' });
  return mockApi({
    ...NETWORK_ROUTES,
    [API.containerImages]: { body: CONTAINER_IMAGES },
    [API.gateways]: { body: { gateways: [{ id: 'lc-gw-abcdefghij', name: 'lc-gw' }] } },
    [API.buckets]: { body: { buckets: [{ name: 'lc-data' }] } },
    [API.capacityProviders]: {
      body: {
        capacityProviders: [
          { id: 'lc_gpu-abcdefghij', arn: CAPACITY_PROVIDER_ARN, name: 'lc_gpu' },
        ],
      },
    },
    [VERSIONS]: {
      body: {
        versions: [
          {
            key: 'agents/agent.zip',
            versionId: 'v2',
            isLatest: true,
            isDeleteMarker: false,
            lastModified: '2026-11-20T20:53:43.809Z',
          },
        ],
      },
    },
    [API.serviceRoles]: { body: SERVICE_ROLES },
    [`POST ${API.serviceRoles}`]: {
      status: 201,
      body: {
        role: {
          name: NEW_ROLE_NAME,
          arn: NEW_ROLE_ARN,
          servicePrincipals: ['bedrock-agentcore.amazonaws.com'],
          createdAt: null,
        },
      },
    },
    [`POST ${API.runtimes}`]: { status: 201, body: { agentRuntime: runtime } },
    [API.runtime(RUNTIME_ID)]: { body: { agentRuntime: createRuntime({ version: '1' }) } },
    [API.endpoints(RUNTIME_ID)]: { body: { endpoints: [createDefaultEndpoint()] } },
  });
}

/** Opens the page and fills in what every agent needs. */
async function openForm() {
  const user = userEvent.setup();
  const fetchMock = mockDeployApi();
  renderApp(PAGE);
  setText(await screen.findByRole('textbox', { name: 'Name' }), RUNTIME_NAME);
  const roleName = screen.getByRole('textbox', { name: 'Role name' });
  expect(roleName).toHaveDisplayValue(/^AmazonBedrockAgentCoreRuntimeDefaultServiceRole-/);
  setText(roleName, NEW_ROLE_NAME);
  const submit = () => user.click(screen.getByRole('button', { name: 'Create runtime' }));
  return { user, fetchMock, submit };
}

function setText(field: HTMLElement, value: string): void {
  fireEvent.change(field, { target: { value } });
}

function fillInCode(): void {
  setText(screen.getByRole('searchbox', { name: 'S3 URI' }), 's3://lc-code/agents/agent.zip');
  setText(screen.getByRole('textbox', { name: 'Agent entry point' }), 'main.py');
}

const CODE_SOURCE = {
  type: 'CODE',
  bucket: 'lc-code',
  key: 'agents/agent.zip',
  runtime: 'PYTHON_3_14',
  entryPoint: ['main.py'],
};

describe('DeployAgentPage', () => {
  it('should suggest a name and show the errors after a submit without a file', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDeployApi();
    renderApp(PAGE);
    const name = await screen.findByRole('textbox', { name: 'Name' });
    expect(name).toHaveDisplayValue(/^hosted_agent_[a-z0-9]+$/);
    setText(name, 'lc-agent');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create runtime' }));

    // Assert
    expect(
      screen.getByText(
        'Start with a letter and use only letters, numbers and underscores, up to 48 characters.',
      ),
    ).toBeVisible();
    expect(
      screen.getByText('Enter the S3 URI of a .zip file, such as s3://bucket/agent.zip.'),
    ).toBeVisible();
    expect(screen.getByText('Enter an entry point.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.runtimes)).toHaveLength(0);
    expect(document.title).toBe('Create runtime | Amazon Bedrock AgentCore | us-east-1');
  });

  it('should refuse an image outside Amazon ECR', async () => {
    // Arrange
    const { user, submit } = await openForm();
    await user.click(screen.getByRole('radio', { name: 'ECR Container' }));
    setText(
      screen.getByPlaceholderText('Enter or choose an image URI'),
      'docker.io/library/nginx:latest',
    );

    // Act
    await submit();

    // Assert
    expect(
      screen.getByText(
        'Enter an Amazon ECR image URI such as <account id>.dkr.ecr.<region>.amazonaws.com/<repository>:<tag>.',
      ),
    ).toBeVisible();
  });

  it('should create the role, then the agent from code with a chosen version, and open it', async () => {
    // Arrange
    const { user, fetchMock, submit } = await openForm();
    const version = screen.getByRole('button', { name: /Object version/ });
    expect(version).toBeDisabled();
    setText(screen.getByPlaceholderText('Enter agent description'), 'Answers questions');
    fillInCode();
    await user.click(version);
    await user.click(await screen.findByRole('option', { name: /^v2 \(latest\)/ }));
    await user.click(screen.getByRole('radio', { name: 'MCP' }));
    await user.click(screen.getByRole('button', { name: 'Add new variable' }));
    setText(screen.getByPlaceholderText('Enter key'), 'MODEL');
    setText(screen.getByPlaceholderText('Enter value'), 'haiku');

    // Act
    await submit();

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toEqual([
      { roleName: NEW_ROLE_NAME },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', API.runtimes)).toEqual([
      {
        ...DEFAULT_SETTINGS,
        name: RUNTIME_NAME,
        description: 'Answers questions',
        source: { ...CODE_SOURCE, versionId: 'v2' },
        roleArn: NEW_ROLE_ARN,
        serverProtocol: 'MCP',
        environmentVariables: { MODEL: 'haiku' },
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: RUNTIME_NAME })).toBeVisible();
  });

  it('should offer the tagged ECR images and an existing role', async () => {
    // Arrange
    const { user, fetchMock, submit } = await openForm();
    await user.click(screen.getByRole('radio', { name: 'ECR Container' }));
    expect(screen.getByText(/The emulator starts no containers/)).toBeVisible();
    await user.click(screen.getByPlaceholderText('Enter or choose an image URI'));
    await user.click(await screen.findByRole('option', { name: new RegExp(IMAGE_URI_V2) }));
    await user.click(screen.getByRole('radio', { name: 'Use another role' }));
    await user.click(screen.getByRole('button', { name: /Service role/ }));
    await user.click(await screen.findByRole('option', { name: /lc-agentcore-runtime-role/ }));

    // Act
    await submit();

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toHaveLength(0);
    expect(getRequestBodies(fetchMock, 'POST', API.runtimes)).toEqual([
      {
        ...DEFAULT_SETTINGS,
        name: RUNTIME_NAME,
        description: '',
        source: { type: 'CONTAINER', containerUri: IMAGE_URI_V2 },
        roleArn: ROLE_ARN,
      },
    ]);
  });

  it('should run an agent in a VPC, on instances, for callers with a token', async () => {
    // Arrange
    const { user, fetchMock, submit } = await openForm();
    fillInCode();
    await user.click(screen.getByRole('radio', { name: 'Instances - new' }));
    expect(screen.getByRole('radio', { name: 'V2 - recommended' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /^Capacity provider/ }));
    await user.click(await screen.findByRole('option', { name: /lc_gpu/ }));
    await user.click(screen.getByRole('radio', { name: 'VPC (Virtual Private Cloud)' }));
    await user.click(screen.getByRole('button', { name: /^VPC/ }));
    await user.click(await screen.findByRole('option', { name: /vpc-a/ }));
    await user.click(screen.getByRole('button', { name: /^Subnets/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(SUBNET_ID) }));
    await user.click(screen.getByRole('button', { name: /^Security groups/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(SECURITY_GROUP_ID) }));
    await user.click(screen.getByRole('radio', { name: 'Use JSON Web Tokens (JWT)' }));
    setText(screen.getByRole('textbox', { name: 'Discovery URL' }), JWT.discoveryUrl);
    expect(screen.getByRole('checkbox', { name: 'Allowed clients' })).toBeDisabled();
    setText(screen.getByRole('textbox', { name: 'Clients' }), 'app');
    await user.click(screen.getByRole('checkbox', { name: 'Allowed gateways' }));
    expect(screen.getByRole('checkbox', { name: 'Allowed clients' })).toBeEnabled();
    await user.click(screen.getByRole('combobox', { name: 'Gateways' }));
    await user.click(await screen.findByRole('option', { name: /gateway\/lc-gw-abcdefghij/ }));
    setText(screen.getByRole('spinbutton', { name: 'Session idle timeout' }), '2');

    // Act
    await submit();

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.runtimes)).toEqual([
      {
        ...DEFAULT_SETTINGS,
        name: RUNTIME_NAME,
        description: '',
        source: CODE_SOURCE,
        roleArn: NEW_ROLE_ARN,
        capacityProviderArn: CAPACITY_PROVIDER_ARN,
        network: { mode: 'VPC', subnetIds: [SUBNET_ID], securityGroupIds: [SECURITY_GROUP_ID] },
        authorizer: {
          type: 'CUSTOM_JWT',
          discoveryUrl: JWT.discoveryUrl,
          allowedAudiences: [],
          allowedClients: ['app'],
          allowedScopes: [],
          allowedGateways: [
            'arn:aws:bedrock-agentcore:us-east-1:000000000000:gateway/lc-gw-abcdefghij',
          ],
          customClaims: [],
          advertisedScopeMapping: {},
        },
        idleSessionTimeoutSeconds: 120,
      },
    ]);
  });

  it('should open the section of a wrong port and save remote access with file systems', async () => {
    // Arrange
    const { user, fetchMock, submit } = await openForm();
    fillInCode();
    await user.click(screen.getByRole('button', { name: 'Additional configurations' }));
    setText(screen.getByRole('textbox', { name: 'Port' }), '80');
    await user.click(screen.getByRole('button', { name: 'Additional configurations' }));

    // Act
    await submit();
    expect(screen.getByText('Enter a value between 8000 and 12000, except 8443.')).toBeVisible();
    setText(screen.getByRole('textbox', { name: 'Port' }), '8090');
    await user.click(screen.getByRole('checkbox', { name: 'Enable remote access' }));
    setText(screen.getByRole('textbox', { name: 'Allowed ports' }), '8090, 9000-9010');
    await user.click(screen.getByRole('button', { name: 'Add filesystem' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add filesystem' }));
    await user.click(dialog.getByRole('radio', { name: 'S3 bucket' }));
    await user.click(dialog.getByRole('button', { name: /^S3 bucket/ }));
    await user.click(await screen.findByRole('option', { name: 'lc-data' }));
    setText(dialog.getByRole('textbox', { name: 'Mount path' }), '/mnt/data');
    await user.click(dialog.getByRole('button', { name: 'Add filesystem' }));
    expect(await screen.findByText('s3://lc-data/')).toBeVisible();
    await submit();

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.runtimes)).toMatchObject([
      {
        serverPort: 8090,
        serverPath: null,
        allowedPorts: [
          { from: 8090, to: 8090 },
          { from: 9000, to: 9010 },
        ],
        fileSystems: [
          { type: 'S3_BUCKET', mountPath: '/mnt/data', source: 'lc-data', prefix: null },
        ],
      },
    ]);
  });
});
