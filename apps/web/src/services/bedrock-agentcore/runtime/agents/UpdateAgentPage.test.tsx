import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  CONTAINER_IMAGES,
  createDefaultEndpoint,
  createRuntime,
  IMAGE_URI,
  IMAGE_URI_V2,
  RUNTIME_ID,
  RUNTIME_NAME,
  SERVICE_ROLES,
} from '../runtime-test-data';
import type { AgentRuntime } from '../runtime-types';

const PAGE = `/bedrock-agentcore/agents/${RUNTIME_ID}/update`;
const UPDATE = `PATCH ${API.runtime(RUNTIME_ID)}`;

function mockUpdateApi(runtime: AgentRuntime, routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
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
      { containerUri: IMAGE_URI },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: RUNTIME_NAME })).toBeVisible();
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

  it('should show code and a VPC that the form cannot edit, and save another field', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockUpdateApi(
      createRuntime({
        containerUri: null,
        code: {
          bucket: 'lc-code',
          key: 'agent.zip',
          versionId: null,
          runtime: 'PYTHON_3_13',
          entryPoint: ['main.py'],
        },
        networkMode: 'VPC',
        vpc: { subnetIds: ['subnet-1'], securityGroupIds: ['sg-1'] },
      }),
    );
    renderApp(PAGE);
    expect(
      await screen.findByText(/This agent runs the code in s3:\/\/lc-code\/agent.zip/),
    ).toBeVisible();
    expect(screen.getByRole('radio', { name: 'VPC' })).toBeChecked();
    expect(screen.getByText('Subnets: subnet-1. Security groups: sg-1.')).toBeVisible();

    // Act
    await user.click(screen.getByRole('radio', { name: 'HTTP' }));
    await user.click(screen.getByRole('button', { name: 'Update agent' }));

    // Assert
    expect(await screen.findByText(`Agent ${RUNTIME_NAME} updated to version 3.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', API.runtime(RUNTIME_ID))).toEqual([
      { serverProtocol: 'HTTP' },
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
