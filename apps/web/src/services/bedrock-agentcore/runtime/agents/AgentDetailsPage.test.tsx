import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  CODE,
  createDefaultEndpoint,
  createEndpoint,
  createRuntime,
  createSummary,
  ENDPOINT_NAME,
  IMAGE_URI,
  IMAGE_URI_V2,
  JWT,
  RUNTIME_ID,
  RUNTIME_NAME,
  SECURITY_GROUP_ID,
  SUBNET_ID,
} from '../runtime-test-data';

const PAGE = `/bedrock-agentcore/agents/${RUNTIME_ID}`;

function mockDetailsApi(extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [API.runtime(RUNTIME_ID)]: { body: { agentRuntime: createRuntime() } },
    [API.versions(RUNTIME_ID)]: {
      body: { versions: [createSummary(), createSummary({ version: '1' })] },
    },
    [API.version(RUNTIME_ID, '1')]: {
      body: {
        agentRuntime: createRuntime({
          version: '1',
          containerUri: IMAGE_URI,
          serverProtocol: 'HTTP',
          environmentVariables: {},
        }),
      },
    },
    [API.endpoints(RUNTIME_ID)]: {
      body: { endpoints: [createDefaultEndpoint(), createEndpoint()] },
    },
    ...extra,
  });
}

describe('AgentDetailsPage', () => {
  it('should show the latest version, its configuration and the endpoints', async () => {
    // Arrange
    mockDetailsApi();

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: RUNTIME_NAME })).toBeVisible();
    expect(screen.getByText(IMAGE_URI_V2)).toBeInTheDocument();
    expect(screen.getByText('MCP')).toBeInTheDocument();
    expect(screen.getByText('Public')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Version 2 \(latest\)/ })).toBeInTheDocument();
    const variables = screen.getByRole('table', { name: 'Environment variables' });
    expect(within(variables).getByText('haiku')).toBeInTheDocument();
    const endpoints = await screen.findByRole('table', { name: 'Endpoints' });
    expect(within(endpoints).getByRole('radio', { name: 'Select DEFAULT' })).toBeDisabled();
    expect(within(endpoints).getByRole('radio', { name: `Select ${ENDPOINT_NAME}` })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Edit endpoint' })).toBeDisabled();
    expect(document.title).toBe(`${RUNTIME_NAME} | Amazon Bedrock AgentCore | us-east-1`);
  });

  it('should show the code, the VPC and the token rules of an agent', async () => {
    // Arrange
    mockDetailsApi({
      [API.runtime(RUNTIME_ID)]: {
        body: {
          agentRuntime: createRuntime({
            containerUri: null,
            code: CODE,
            networkMode: 'VPC',
            vpc: { subnetIds: [SUBNET_ID], securityGroupIds: [SECURITY_GROUP_ID] },
            jwt: JWT,
            capacityProviderArn:
              'arn:aws:bedrock-agentcore:us-east-1:000000000000:capacity-provider/lc_gpu-abcdefghij',
          }),
        },
      },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('s3://lc-code/agents/agent.zip')).toBeVisible();
    for (const text of ['Python 3.13', 'main.py', SUBNET_ID, SECURITY_GROUP_ID, JWT.discoveryUrl]) {
      expect(screen.getByText(text)).toBeVisible();
    }
    expect(screen.getByText('JSON Web Tokens (JWT)')).toBeVisible();
    expect(screen.getByText('team equals support')).toBeVisible();
    expect(screen.queryByText('Container image URI')).toBeNull();
    expect(screen.getByRole('link', { name: 'lc_gpu-abcdefghij' })).toHaveAttribute(
      'href',
      '/bedrock-agentcore/capacity-providers/lc_gpu-abcdefghij',
    );
  });

  it('should show an older version picked in the version select', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetailsApi();
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: /Version 2 \(latest\)/ }));

    // Act
    await user.click(await screen.findByRole('option', { name: /^Version 1/ }));

    // Assert
    expect(
      await screen.findByText('You are viewing version 1. Version 2 is the latest version.'),
    ).toBeVisible();
    expect(await screen.findByText(IMAGE_URI)).toBeInTheDocument();
    expect(screen.getByText('This version has no environment variables.')).toBeInTheDocument();
  });

  it('should add an endpoint on the version chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi({
      [`POST ${API.endpoints(RUNTIME_ID)}`]: {
        status: 201,
        body: { endpoint: createEndpoint({ name: 'lc_staging', status: 'CREATING' }) },
      },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Add endpoint' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add endpoint' });
    await user.type(within(dialog).getByPlaceholderText('Enter endpoint name'), 'lc_staging');
    await user.type(within(dialog).getByPlaceholderText('Enter description'), 'Staging');
    await user.click(within(dialog).getByRole('button', { name: /Version 2/ }));
    await user.click(await within(dialog).findByRole('option', { name: /^Version 1/ }));

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add endpoint' }));

    // Assert
    expect(await screen.findByText('Endpoint lc_staging added.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.endpoints(RUNTIME_ID))).toEqual([
      { name: 'lc_staging', version: '1', description: 'Staging' },
    ]);
  });

  it('should refuse an endpoint name with a hyphen', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi();
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Add endpoint' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add endpoint' });
    await user.type(within(dialog).getByPlaceholderText('Enter endpoint name'), 'lc-staging');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add endpoint' }));

    // Assert
    expect(
      within(dialog).getByText(
        'Start with a letter and use only letters, numbers and underscores, up to 48 characters.',
      ),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.endpoints(RUNTIME_ID))).toHaveLength(0);
  });

  it('should move an endpoint to another version', async () => {
    // Arrange
    const user = userEvent.setup();
    const endpointPath = API.endpoint(RUNTIME_ID, ENDPOINT_NAME);
    const fetchMock = mockDetailsApi({
      [`PATCH ${endpointPath}`]: {
        body: { endpoint: createEndpoint({ status: 'UPDATING', targetVersion: '2' }) },
      },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: `Select ${ENDPOINT_NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Edit endpoint' }));
    const dialog = await screen.findByRole('dialog', { name: `Edit endpoint ${ENDPOINT_NAME}` });
    await user.click(within(dialog).getByRole('button', { name: /Version 1/ }));
    await user.click(await within(dialog).findByRole('option', { name: /^Version 2 \(latest\)/ }));

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(`Endpoint ${ENDPOINT_NAME} updated.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', endpointPath)).toEqual([{ version: '2' }]);
  });

  it('should keep a version that was changed elsewhere when only the description is edited', async () => {
    // Arrange
    const user = userEvent.setup();
    const endpointPath = API.endpoint(RUNTIME_ID, ENDPOINT_NAME);
    let endpoint = createEndpoint();
    const fetchMock = mockDetailsApi({
      [API.endpoints(RUNTIME_ID)]: () => ({
        body: { endpoints: [createDefaultEndpoint(), endpoint] },
      }),
      [`PATCH ${endpointPath}`]: { body: { endpoint: createEndpoint() } },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: `Select ${ENDPOINT_NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Edit endpoint' }));
    const dialog = await screen.findByRole('dialog', { name: `Edit endpoint ${ENDPOINT_NAME}` });
    endpoint = createEndpoint({ liveVersion: '2', targetVersion: '2' });

    // Act
    await user.type(within(dialog).getByPlaceholderText('Enter description'), ' only');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(`Endpoint ${ENDPOINT_NAME} updated.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', endpointPath)).toEqual([
      { description: 'Pinned to the first version only' },
    ]);
  });

  it('should close the dialog and send nothing when nothing was changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi();
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: `Select ${ENDPOINT_NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Edit endpoint' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(screen.queryByRole('dialog', { name: `Edit endpoint ${ENDPOINT_NAME}` })).toBeNull();
    expect(
      getRequestBodies(fetchMock, 'PATCH', API.endpoint(RUNTIME_ID, ENDPOINT_NAME)),
    ).toHaveLength(0);
  });

  it('should say that a description cannot be removed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi();
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: `Select ${ENDPOINT_NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Edit endpoint' }));
    const dialog = await screen.findByRole('dialog', { name: `Edit endpoint ${ENDPOINT_NAME}` });

    // Act
    await user.clear(within(dialog).getByPlaceholderText('Enter description'));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(within(dialog).getByText('A description can be changed but not removed.')).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PATCH', API.endpoint(RUNTIME_ID, ENDPOINT_NAME)),
    ).toHaveLength(0);
  });

  it('should show why an endpoint could not be changed in the dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetailsApi({
      [`PATCH ${API.endpoint(RUNTIME_ID, ENDPOINT_NAME)}`]: {
        status: 409,
        body: errorBody('ConflictException', 'The endpoint is currently being modified.'),
      },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: `Select ${ENDPOINT_NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Edit endpoint' }));
    const dialog = await screen.findByRole('dialog', { name: `Edit endpoint ${ENDPOINT_NAME}` });

    // Act
    await user.type(within(dialog).getByPlaceholderText('Enter description'), ' only');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await within(dialog).findByText('The endpoint is currently being modified.'),
    ).toBeVisible();
  });

  it('should delete an endpoint', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const endpointPath = API.endpoint(RUNTIME_ID, ENDPOINT_NAME);
    const fetchMock = mockDetailsApi({
      [API.endpoints(RUNTIME_ID)]: () => ({
        body: { endpoints: [createDefaultEndpoint(), ...(isDeleted ? [] : [createEndpoint()])] },
      }),
      [`DELETE ${endpointPath}`]: async () => {
        isDeleted = true;
        await waitFor(() =>
          expect(screen.queryByRole('radio', { name: `Select ${ENDPOINT_NAME}` })).toBeNull(),
        );
        return { status: 204 };
      },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: `Select ${ENDPOINT_NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Delete endpoint' }));
    const dialog = await screen.findByRole('dialog', {
      name: `Delete endpoint ${ENDPOINT_NAME}?`,
    });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    // The list is read again before the delete has answered, as polling can do
    await user.click(screen.getByRole('button', { name: 'Refresh endpoints' }));

    // Assert
    expect(await screen.findByText(`Endpoint ${ENDPOINT_NAME} deleted.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', endpointPath)).toHaveLength(1);
  });

  it('should delete the agent and return to the Agents page', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi({
      [`DELETE ${API.runtime(RUNTIME_ID)}`]: { status: 204 },
      [API.runtimes]: { body: { agentRuntimes: [] } },
      [API.harnesses]: { body: { harnesses: [] } },
    });
    renderApp(PAGE);
    await screen.findByRole('heading', { level: 1, name: RUNTIME_NAME });
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: `Delete ${RUNTIME_NAME}?` });

    // Act
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} deleted.`)).toBeVisible();
    expect(await screen.findByText("You don't have any agents yet")).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', API.runtime(RUNTIME_ID))).toHaveLength(1);
  });

  it('should say when the agent does not exist', async () => {
    // Arrange
    mockApi({
      [API.runtime('missing-abcdefghij')]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Agent not found!'),
      },
    });

    // Act
    renderApp('/bedrock-agentcore/agents/missing-abcdefghij');

    // Assert
    expect(await screen.findByText('Agent not found')).toBeVisible();
  });
});
