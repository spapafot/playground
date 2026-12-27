import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  CONTAINER_IMAGES,
  createDefaultEndpoint,
  createRuntime,
  IMAGE_URI,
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
  serverProtocol: 'HTTP',
  authorizer: { type: 'AWS_IAM' },
  environmentVariables: {},
  idleSessionTimeoutSeconds: 900,
  maxLifetimeSeconds: 28800,
  tags: {},
};

function mockDeployApi() {
  const runtime = createRuntime({ version: '1', status: 'CREATING' });
  return mockApi({
    ...NETWORK_ROUTES,
    [API.containerImages]: { body: CONTAINER_IMAGES },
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

describe('DeployAgentPage', () => {
  it('should show the errors after a submit without a name or image', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDeployApi();
    renderApp(PAGE);
    await user.type(await screen.findByPlaceholderText('Enter agent name'), 'lc-agent');

    // Act
    await user.click(screen.getByRole('button', { name: 'Deploy agent' }));

    // Assert
    expect(
      screen.getByText(
        'Start with a letter and use only letters, numbers and underscores, up to 48 characters.',
      ),
    ).toBeVisible();
    expect(screen.getByText('Enter a container image URI.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.runtimes)).toHaveLength(0);
    expect(document.title).toBe('Deploy your code | Amazon Bedrock AgentCore | us-east-1');
  });

  it('should refuse an image outside Amazon ECR', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDeployApi();
    renderApp(PAGE);
    await user.type(await screen.findByPlaceholderText('Enter agent name'), RUNTIME_NAME);
    await user.type(
      screen.getByPlaceholderText('Enter or choose an image URI'),
      'docker.io/library/nginx:latest',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Deploy agent' }));

    // Assert
    expect(
      screen.getByText(
        'Enter an Amazon ECR image URI such as <account id>.dkr.ecr.<region>.amazonaws.com/<repository>:<tag>.',
      ),
    ).toBeVisible();
  });

  it('should create the role, then the agent with every setting, and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDeployApi();
    renderApp(PAGE);
    await user.type(await screen.findByPlaceholderText('Enter agent name'), RUNTIME_NAME);
    await user.type(screen.getByPlaceholderText('Enter description'), 'Answers questions');
    await user.type(screen.getByPlaceholderText('Enter or choose an image URI'), IMAGE_URI);
    const roleName = screen.getByRole('textbox', { name: 'Service role name' });
    await user.clear(roleName);
    await user.type(roleName, NEW_ROLE_NAME);
    await user.click(screen.getByRole('radio', { name: /^MCP/ }));
    await user.click(screen.getByRole('button', { name: 'Add environment variable' }));
    fireEvent.change(screen.getByPlaceholderText('Enter key'), { target: { value: 'MODEL' } });
    await user.type(screen.getByPlaceholderText('Enter value'), 'haiku');
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    const [, tagKey] = screen.getAllByPlaceholderText('Enter key');
    fireEvent.change(tagKey as HTMLElement, { target: { value: 'team' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Deploy agent' }));

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toEqual([
      { roleName: NEW_ROLE_NAME },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', API.runtimes)).toEqual([
      {
        name: RUNTIME_NAME,
        description: 'Answers questions',
        ...DEFAULT_SETTINGS,
        source: { type: 'CONTAINER', containerUri: IMAGE_URI },
        roleArn: NEW_ROLE_ARN,
        serverProtocol: 'MCP',
        environmentVariables: { MODEL: 'haiku' },
        tags: { team: '' },
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: RUNTIME_NAME })).toBeVisible();
  });

  it('should offer the tagged ECR images and an existing role', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDeployApi();
    renderApp(PAGE);
    await user.type(await screen.findByPlaceholderText('Enter agent name'), RUNTIME_NAME);
    await user.click(screen.getByPlaceholderText('Enter or choose an image URI'));
    await user.click(await screen.findByRole('option', { name: new RegExp(IMAGE_URI_V2) }));
    await user.click(screen.getByRole('radio', { name: 'Use an existing service role' }));
    await user.click(screen.getByRole('button', { name: /Service role/ }));
    await user.click(await screen.findByRole('option', { name: /lc-agentcore-runtime-role/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Deploy agent' }));

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toHaveLength(0);
    expect(getRequestBodies(fetchMock, 'POST', API.runtimes)).toEqual([
      {
        name: RUNTIME_NAME,
        description: '',
        ...DEFAULT_SETTINGS,
        source: { type: 'CONTAINER', containerUri: IMAGE_URI_V2 },
        roleArn: ROLE_ARN,
      },
    ]);
  });

  it('should deploy code in a VPC that callers reach with a token', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDeployApi();
    renderApp(PAGE);
    fireEvent.change(await screen.findByPlaceholderText('Enter agent name'), {
      target: { value: RUNTIME_NAME },
    });
    await user.click(screen.getByRole('radio', { name: 'Code in Amazon S3' }));
    expect(screen.queryByPlaceholderText('Enter or choose an image URI')).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'S3 URI' }), {
      target: { value: 's3://lc-code/agents/agent.zip' },
    });
    fireEvent.change(screen.getByPlaceholderText('main.py'), { target: { value: 'main.py' } });
    await user.click(screen.getByRole('radio', { name: 'VPC' }));
    await user.click(screen.getByRole('button', { name: /^VPC/ }));
    await user.click(await screen.findByRole('option', { name: /vpc-a/ }));
    await user.click(screen.getByRole('button', { name: /^Subnets/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(SUBNET_ID) }));
    await user.click(screen.getByRole('button', { name: /^Security groups/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(SECURITY_GROUP_ID) }));
    await user.click(screen.getByRole('radio', { name: 'Use JSON Web Tokens (JWT)' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Discovery URL' }), {
      target: { value: JWT.discoveryUrl },
    });
    fireEvent.change(screen.getByPlaceholderText('Enter client IDs'), { target: { value: 'app' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Idle session timeout' }), {
      target: { value: '120' },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Deploy agent' }));

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.runtimes)).toEqual([
      {
        ...DEFAULT_SETTINGS,
        name: RUNTIME_NAME,
        description: '',
        source: {
          type: 'CODE',
          bucket: 'lc-code',
          key: 'agents/agent.zip',
          runtime: 'PYTHON_3_13',
          entryPoint: ['main.py'],
        },
        roleArn: NEW_ROLE_ARN,
        network: { mode: 'VPC', subnetIds: [SUBNET_ID], securityGroupIds: [SECURITY_GROUP_ID] },
        authorizer: {
          type: 'CUSTOM_JWT',
          discoveryUrl: JWT.discoveryUrl,
          allowedAudiences: [],
          allowedClients: ['app'],
          allowedScopes: [],
          customClaims: [],
          advertisedScopeMapping: {},
        },
        idleSessionTimeoutSeconds: 120,
      },
    ]);
  });
});
