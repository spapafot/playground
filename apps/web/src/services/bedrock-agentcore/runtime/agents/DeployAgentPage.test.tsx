import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { createUserPoolDetail } from '../../../cognito/cognito-test-data';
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
  uploadRoute,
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

const POOL_ID = 'us-east-1_LcAgent01';
const POOL_DOMAIN = 'lc-agent-pool';
const POOL_API = `/api/cognito/user-pools/${POOL_ID}`;
const DELETE_POOL = `${POOL_API}?domain=${POOL_DOMAIN}`;
const FOLDER = '11111111-2222-4333-8444-555555555555';

function mockDeployApi(routes: Parameters<typeof mockApi>[0] = {}) {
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
    [`${API.serviceRoles}/${NEW_ROLE_NAME}/usage`]: { body: { inUse: false } },
    [`DELETE ${API.serviceRoles}/${NEW_ROLE_NAME}`]: { status: 204 },
    [`POST ${API.runtimes}`]: { status: 201, body: { agentRuntime: runtime } },
    [API.runtime(RUNTIME_ID)]: { body: { agentRuntime: createRuntime({ version: '1' }) } },
    [API.endpoints(RUNTIME_ID)]: { body: { endpoints: [createDefaultEndpoint()] } },
    'POST /api/cognito/user-pools/setup': {
      status: 201,
      body: {
        userPool: { id: POOL_ID, name: 'User pool - lc' },
        appClient: { clientId: 'lcclient', clientName: RUNTIME_NAME },
      },
    },
    [POOL_API]: { body: { userPool: createUserPoolDetail({ id: POOL_ID, domain: POOL_DOMAIN }) } },
    [`DELETE ${DELETE_POOL}`]: { status: 204 },
    ...routes,
  });
}

/** Opens the page and fills in what every agent needs. */
async function openForm(routes?: Parameters<typeof mockApi>[0]) {
  const user = userEvent.setup();
  const fetchMock = mockDeployApi(routes);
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
  afterEach(() => vi.restoreAllMocks());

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
    setText(screen.getByPlaceholderText('Enter image URI'), 'docker.io/library/nginx:latest');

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
    setText(screen.getByRole('textbox', { name: 'Key' }), 'MODEL');
    setText(screen.getByRole('textbox', { name: 'Value - optional' }), 'haiku');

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
    expect(screen.getByRole('button', { name: /^View the repository/ })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Browse images' }));
    const browser = within(await screen.findByRole('dialog', { name: 'Browse images' }));
    await user.click(await browser.findByRole('radio', { name: IMAGE_URI_V2 }));
    await user.click(browser.getByRole('button', { name: 'Choose' }));
    expect(screen.getByRole('link', { name: /^View the repository/ })).toHaveAttribute(
      'href',
      expect.stringContaining('/ecr/'),
    );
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

  it('should run an agent in a VPC for callers with a token', async () => {
    // Arrange
    const { user, fetchMock, submit } = await openForm();
    fillInCode();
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
    await user.click(screen.getByRole('combobox', { name: 'Gateway 1' }));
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

  it('should hide the port, the network and the file systems of an agent on instances', async () => {
    // Arrange
    const { user, fetchMock, submit } = await openForm();
    fillInCode();
    await user.click(screen.getByRole('radio', { name: 'VPC (Virtual Private Cloud)' }));

    // Act
    await user.click(screen.getByRole('radio', { name: 'Instances - new' }));
    expect(screen.getByRole('radio', { name: 'V2 - recommended' })).toBeDisabled();
    expect(screen.queryByRole('radio', { name: 'VPC (Virtual Private Cloud)' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Additional configurations' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add filesystem' })).toBeNull();
    // The filled form stays while the user creates one
    expect(screen.getByRole('link', { name: /^create new/ })).toHaveAttribute('target', '_blank');
    await user.click(screen.getByRole('button', { name: /^Capacity provider/ }));
    await user.click(await screen.findByRole('option', { name: /lc_gpu/ }));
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
      },
    ]);
  });

  it('should open the section of a wrong port and save remote access with file systems', async () => {
    // Arrange
    const { user, fetchMock, submit } = await openForm();
    fillInCode();
    const section = screen.getByRole('button', { name: 'Additional configurations' });
    expect(section).toHaveAttribute('aria-expanded', 'false');
    await user.click(section);
    setText(screen.getByRole('textbox', { name: 'Port' }), '80');
    await user.click(section);
    expect(section).toHaveAttribute('aria-expanded', 'false');

    // Act
    await submit();
    expect(section).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Enter a value between 8000 and 12000, except 8443.')).toBeVisible();
    setText(screen.getByRole('textbox', { name: 'Port' }), '8090');
    // The right value does not close it over the field that the user is in
    expect(section).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('checkbox', { name: 'Enable remote access' }));
    expect(screen.getByRole('textbox', { name: 'Port value 1' })).toHaveValue('8090');
    await user.click(screen.getByRole('button', { name: 'Add port' }));
    expect(screen.getByText('You can add up to 3 more ports or port ranges.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /^Kind of port 2/ }));
    await user.click(await screen.findByRole('option', { name: 'Port range' }));
    setText(screen.getByRole('textbox', { name: 'Port value 2' }), '9000-9010');
    await user.click(screen.getByRole('radio', { name: 'V2 - recommended' }));
    const opener = screen.getByRole('button', { name: 'Add filesystem' });
    const fileSystems = screen.getByRole('button', { name: /^Filesystem configuration/ });
    expect(fileSystems).toHaveAttribute('aria-expanded', 'false');
    await user.click(opener);
    const panel = within(await screen.findByRole('region', { name: 'Add filesystem' }));
    expect(screen.getByRole('main')).toHaveAttribute('inert');
    await user.click(panel.getByRole('radio', { name: 'S3 bucket - new' }));
    await user.click(panel.getByRole('button', { name: /^S3 bucket/ }));
    await user.click(await screen.findByRole('option', { name: 'lc-data' }));
    setText(panel.getByRole('textbox', { name: 'Mount path' }), 'data');
    await user.click(panel.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('s3://lc-data/')).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Add filesystem' })).toBeNull();
    expect(fileSystems).toHaveAttribute('aria-expanded', 'true');
    expect(opener).toHaveFocus();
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

  it('should offer buckets as filesystems only for platform version V2', async () => {
    // Arrange
    const { user } = await openForm();
    const opener = screen.getByRole('button', { name: 'Add filesystem' });

    // Act
    await user.click(opener);
    const panel = within(await screen.findByRole('region', { name: 'Add filesystem' }));

    // Assert
    expect(panel.getByRole('radio', { name: 'S3 bucket - new' })).toBeDisabled();
    expect(panel.getByText('Requires runtime platform version V2.')).toBeVisible();
    await user.click(panel.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('region', { name: 'Add filesystem' })).toBeNull();
    expect(opener).toHaveFocus();
  });

  it('should upload the file once, also when the first save is refused', async () => {
    // Arrange
    vi.spyOn(crypto, 'randomUUID').mockReturnValue(FOLDER);
    const upload = uploadRoute(`agents/${RUNTIME_NAME}`, FOLDER, 'agent.zip');
    const { user, fetchMock, submit } = await openForm({
      [`PUT ${upload}`]: { body: { key: 'agent.zip' } },
      [`POST ${API.runtimes}`]: { status: 400, body: errorBody('ValidationException', 'No.') },
    });
    await user.click(screen.getByRole('radio', { name: 'Upload to S3' }));
    setText(screen.getByRole('textbox', { name: 'Agent entry point' }), 'main.py');
    await submit();
    expect(screen.getByText('Choose a .zip file.')).toBeVisible();
    expect(screen.getByText(/^Enter the S3 URI of a bucket or folder/)).toBeVisible();

    // Act
    await user.upload(screen.getByLabelText(/Upload agent file/), new File(['zip'], 'agent.zip'));
    setText(screen.getByRole('searchbox', { name: 'Destination folder' }), 's3://lc-data/agents');
    await submit();
    expect(await screen.findByText('Failed to create agent')).toBeVisible();
    await submit();

    // Assert
    const key = `agents/${RUNTIME_NAME}/${FOLDER}/agent.zip`;
    const source = { ...CODE_SOURCE, bucket: 'lc-data', key };
    expect(getRequestBodies(fetchMock, 'POST', API.runtimes)).toMatchObject([
      { source },
      { source },
    ]);
    expect(fetchMock.mock.calls.filter(([url]) => url === upload)).toHaveLength(1);
    expect(screen.getByRole('searchbox', { name: 'S3 URI' })).toHaveValue(`s3://lc-data/${key}`);
  });

  it('should create a user pool whose client is the only one allowed', async () => {
    // Arrange
    const { user, fetchMock, submit } = await openForm();
    fillInCode();
    await user.click(screen.getByRole('radio', { name: 'Use JSON Web Tokens (JWT)' }));
    await user.click(screen.getByRole('radio', { name: /^Quick create configurations/ }));
    expect(screen.queryByRole('textbox', { name: 'Discovery URL' })).toBeNull();

    // Act
    await submit();

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', '/api/cognito/user-pools/setup')).toMatchObject([
      { applicationType: 'machine-to-machine', applicationName: RUNTIME_NAME },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', API.runtimes)).toMatchObject([
      {
        authorizer: {
          type: 'CUSTOM_JWT',
          discoveryUrl: `https://cognito-idp.us-east-1.amazonaws.com/${POOL_ID}/.well-known/openid-configuration`,
          allowedClients: ['lcclient'],
        },
      },
    ]);
    expect(getRequestBodies(fetchMock, 'DELETE', DELETE_POOL)).toHaveLength(0);
  });

  it.each([
    { status: 400, deletions: 1, text: /^No\.$/ },
    { status: 503, deletions: 0, text: /The new user pool User pool - lc was kept/ },
  ])(
    'should delete the new user pool only when a save is refused for certain ($status)',
    async ({ status, deletions, text }) => {
      // Arrange
      const { user, fetchMock, submit } = await openForm({
        [`POST ${API.runtimes}`]: { status, body: errorBody('Failure', 'No.') },
      });
      fillInCode();
      await user.click(screen.getByRole('radio', { name: 'Use JSON Web Tokens (JWT)' }));
      await user.click(screen.getByRole('radio', { name: /^Quick create configurations/ }));

      // Act
      await submit();

      // Assert
      expect(await screen.findByText(text)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', DELETE_POOL)).toHaveLength(deletions);
    },
  );
});
