import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  CODE,
  CONTAINER_IMAGES,
  createDefaultEndpoint,
  createRuntime,
  IMAGE_URI,
  IMAGE_URI_V2,
  JWT,
  NETWORK_ROUTES,
  RUNTIME_ID,
  RUNTIME_NAME,
  SECURITY_GROUP_ID,
  SERVICE_ROLES,
  SUBNET_ID,
  uploadRoute,
} from '../runtime-test-data';
import type { AgentRuntime } from '../runtime-types';

const PAGE = `/bedrock-agentcore/agents/${RUNTIME_ID}/update`;
const UPDATE = `PATCH ${API.runtime(RUNTIME_ID)}`;

function mockUpdateApi(runtime: AgentRuntime, routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...NETWORK_ROUTES,
    [API.containerImages]: { body: CONTAINER_IMAGES },
    [API.serviceRoles]: { body: SERVICE_ROLES },
    [API.runtime(RUNTIME_ID)]: { body: { agentRuntime: runtime } },
    [UPDATE]: {
      body: { agentRuntime: createRuntime({ version: '3', status: 'UPDATING' }) },
    },
    [API.endpoints(RUNTIME_ID)]: { body: { endpoints: [createDefaultEndpoint()] } },
    ...routes,
  });
}

describe('UpdateAgentPage', () => {
  it('should start from the latest version and send only the new image', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockUpdateApi(createRuntime());
    renderApp(PAGE);
    expect(
      await screen.findByRole('heading', { level: 1, name: `Update ${RUNTIME_NAME}` }),
    ).toBeVisible();
    expect(
      screen.getByText('Saving creates version 3. The DEFAULT endpoint moves to the new version.'),
    ).toBeVisible();
    expect(screen.queryByPlaceholderText('Enter agent name')).toBeNull();
    const image = screen.getByPlaceholderText('Enter or choose an image URI');
    expect(image).toHaveValue(IMAGE_URI_V2);

    // Act
    await user.clear(image);
    await user.type(image, IMAGE_URI);
    await user.click(screen.getByRole('button', { name: 'Update agent' }));

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} updated to version 3.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', API.runtime(RUNTIME_ID))).toEqual([
      {
        source: { type: 'CONTAINER', containerUri: IMAGE_URI },
        loaded: { source: { containerUri: IMAGE_URI_V2, code: null } },
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: RUNTIME_NAME })).toBeVisible();
  });

  it('should upload a new file of the code and send its place', async () => {
    // Arrange
    const user = userEvent.setup();
    const folder = '11111111-2222-4333-8444-555555555555';
    const randomId = vi.spyOn(crypto, 'randomUUID').mockReturnValue(folder);
    const fetchMock = mockUpdateApi(createRuntime({ containerUri: null, code: CODE }), {
      [API.buckets]: { body: { buckets: [{ name: 'lc-data' }] } },
      [`PUT ${uploadRoute(RUNTIME_NAME, folder, 'new.zip')}`]: { body: { key: 'new.zip' } },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: 'Upload to S3' }));
    await user.upload(screen.getByLabelText(/Agent zip file/), new File(['zip'], 'new.zip'));
    await user.click(screen.getByRole('button', { name: /^S3 bucket/ }));
    await user.click(await screen.findByRole('option', { name: 'lc-data' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Update agent' }));

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} updated to version 3.`)).toBeVisible();
    const { runtime, entryPoint } = CODE;
    const key = `${RUNTIME_NAME}/${folder}/new.zip`;
    expect(getRequestBodies(fetchMock, 'PATCH', API.runtime(RUNTIME_ID))).toEqual([
      {
        source: { type: 'CODE', bucket: 'lc-data', key, runtime, entryPoint },
        loaded: { source: { containerUri: null, code: CODE } },
      },
    ]);
    randomId.mockRestore();
  });

  it('should send nothing and go back when nothing was changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockUpdateApi(createRuntime());
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Update agent' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: RUNTIME_NAME })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', API.runtime(RUNTIME_ID))).toHaveLength(0);
  });

  it('should show the code, the VPC and the claims, and save another field alone', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockUpdateApi(
      createRuntime({
        containerUri: null,
        code: CODE,
        networkMode: 'VPC',
        vpc: { subnetIds: [SUBNET_ID], securityGroupIds: [SECURITY_GROUP_ID] },
        jwt: JWT,
      }),
    );
    renderApp(PAGE);
    expect(await screen.findByRole('searchbox', { name: 'S3 URI' })).toHaveValue(
      's3://lc-code/agents/agent.zip',
    );
    expect(await screen.findByText('vpc-a (main)')).toBeVisible();
    expect(screen.getByText(`${SECURITY_GROUP_ID} (web)`)).toBeVisible();
    expect(screen.getByRole('checkbox', { name: 'Custom claims' })).toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Claim name' })).toHaveValue('team');
    expect(screen.getByRole('textbox', { name: 'Match value' })).toHaveValue('support');

    // Act
    await user.click(screen.getByRole('radio', { name: 'HTTP' }));
    await user.click(screen.getByRole('button', { name: 'Update agent' }));

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} updated to version 3.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', API.runtime(RUNTIME_ID))).toEqual([
      { serverProtocol: 'HTTP' },
    ]);
  });

  it('should keep the new image after a change elsewhere, and save it with the second try', async () => {
    // Arrange
    const user = userEvent.setup();
    const before = createRuntime();
    const after = createRuntime({
      version: '3',
      containerUri: null,
      code: CODE,
      environmentVariables: { MODEL: 'haiku', ELSEWHERE: 'yes' },
    });
    const fetchMock = mockUpdateApi(
      before,
      changedElsewhere({
        read: API.runtime(RUNTIME_ID),
        save: UPDATE,
        before: { agentRuntime: before },
        after: { agentRuntime: after },
        saved: { status: 200, body: { agentRuntime: createRuntime({ version: '4' }) } },
      }),
    );
    renderApp(PAGE);
    const image = await screen.findByPlaceholderText('Enter or choose an image URI');
    await user.clear(image);
    await user.type(image, IMAGE_URI);

    // Act
    await user.click(screen.getByRole('button', { name: 'Update agent' }));
    expect(await screen.findByText('The agent changed since you opened this page')).toBeVisible();
    expect(screen.getByText('Source type: S3 Source')).toBeVisible();
    expect(screen.getByText('S3 URI: s3://lc-code/agents/agent.zip')).toBeVisible();
    expect(screen.getByPlaceholderText('Enter or choose an image URI')).toHaveValue(IMAGE_URI);
    expect(screen.getByDisplayValue('ELSEWHERE')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Update agent' }));

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} updated to version 4.`)).toBeVisible();
    const source = { type: 'CONTAINER', containerUri: IMAGE_URI };
    expect(getRequestBodies(fetchMock, 'PATCH', API.runtime(RUNTIME_ID))).toEqual([
      { source, loaded: { source: { containerUri: IMAGE_URI_V2, code: null } } },
      { source, loaded: { source: { containerUri: null, code: CODE } } },
    ]);
  });

  it('should take the agent off a capacity provider, also after it got another one', async () => {
    // Arrange
    const user = userEvent.setup();
    const arnOf = (name: string) =>
      `arn:aws:bedrock-agentcore:us-east-1:000000000000:capacity-provider/${name}-abcdefghij`;
    const before = createRuntime({ capacityProviderArn: arnOf('lc_gpu') });
    const after = createRuntime({ version: '3', capacityProviderArn: arnOf('lc_arm') });
    const fetchMock = mockUpdateApi(before, {
      ...changedElsewhere({
        read: API.runtime(RUNTIME_ID),
        save: UPDATE,
        before: { agentRuntime: before },
        after: { agentRuntime: after },
        saved: { status: 200, body: { agentRuntime: createRuntime({ version: '4' }) } },
      }),
      [API.capacityProviders]: { body: { capacityProviders: [] } },
    });
    renderApp(PAGE);
    expect(await screen.findByRole('button', { name: /lc_gpu-abcdefghij/ })).toBeVisible();

    // Act
    await user.click(screen.getByRole('radio', { name: 'microVMs' }));
    await user.click(screen.getByRole('button', { name: 'Update agent' }));
    expect(await screen.findByText('Capacity provider: lc_arm-abcdefghij')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Update agent' }));

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} updated to version 4.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', API.runtime(RUNTIME_ID))).toEqual([
      { capacityProviderArn: null, loaded: { capacityProviderArn: before.capacityProviderArn } },
      { capacityProviderArn: null, loaded: { capacityProviderArn: after.capacityProviderArn } },
    ]);
  });

  it('should say that an idle time is longer than the runtime lifecycle', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockUpdateApi(
      createRuntime({ idleSessionTimeoutSeconds: 300, maxLifetimeSeconds: 4000 }),
    );
    renderApp(PAGE);
    const idle = await screen.findByRole('spinbutton', { name: 'Session idle timeout' });

    // Act
    await user.clear(idle);
    await user.type(idle, '67');
    await user.click(screen.getByRole('button', { name: 'Update agent' }));

    // Assert
    expect(await screen.findByText('Enter at most the runtime lifecycle.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', API.runtime(RUNTIME_ID))).toHaveLength(0);
  });

  it('should delete the new role of a refused save and say when it could not', async () => {
    // Arrange
    const user = userEvent.setup();
    const role = {
      name: 'NewAgentRole',
      arn: 'arn:aws:iam::000000000000:role/NewAgentRole',
      servicePrincipals: [],
      createdAt: null,
    };
    const fetchMock = mockUpdateApi(createRuntime(), {
      ...changedElsewhere({
        read: API.runtime(RUNTIME_ID),
        save: UPDATE,
        before: { agentRuntime: createRuntime() },
        after: { agentRuntime: createRuntime({ version: '3', containerUri: IMAGE_URI }) },
      }),
      [`POST ${API.serviceRoles}`]: { status: 201, body: { role, created: true } },
      [`${API.serviceRoles}/${role.name}/usage`]: { body: { inUse: false } },
      [`DELETE ${API.serviceRoles}/${role.name}`]: {
        status: 403,
        body: errorBody('AccessDenied', 'Not allowed'),
      },
    });
    renderApp(PAGE);
    const image = await screen.findByPlaceholderText('Enter or choose an image URI');

    // Act
    await user.type(image, '-2');
    await user.click(screen.getByRole('radio', { name: 'Create default role' }));
    await user.click(screen.getByRole('button', { name: 'Update agent' }));

    // Assert
    expect(await screen.findByText('The agent changed since you opened this page')).toBeVisible();
    expect(
      screen.getByText(/new service role NewAgentRole could not be deleted again: Not allowed/),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', API.runtime(RUNTIME_ID))).toMatchObject([
      { roleArn: role.arn },
    ]);
  });

  it('should say in plain words that the agent was deleted meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const missing = {
      status: 404,
      body: errorBody('ResourceNotFoundException', `Agent runtime ${RUNTIME_ID} not found!`),
    };
    mockUpdateApi(createRuntime(), {
      [API.runtime(RUNTIME_ID)]: () =>
        isDeleted ? missing : { body: { agentRuntime: createRuntime() } },
      [UPDATE]: () => {
        isDeleted = true;
        return missing;
      },
    });
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'HTTP' }));
    await user.click(screen.getByRole('button', { name: 'Update agent' }));

    // Assert
    expect(
      await screen.findByText('Nothing was saved. It was deleted since you opened this page.'),
    ).toBeVisible();
    expect(await screen.findByText('Agent not found')).toBeVisible();
  });
});
