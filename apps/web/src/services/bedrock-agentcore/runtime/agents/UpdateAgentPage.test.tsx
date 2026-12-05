import { screen } from '@testing-library/react';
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
  ROLE_ARN,
  RUNTIME_ID,
  RUNTIME_NAME,
  SERVICE_ROLES,
} from '../runtime-test-data';

describe('UpdateAgentPage', () => {
  it('should start from the latest version and send the whole configuration again', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [API.containerImages]: { body: CONTAINER_IMAGES },
      [API.serviceRoles]: { body: SERVICE_ROLES },
      [API.runtime(RUNTIME_ID)]: { body: { agentRuntime: createRuntime() } },
      [`PUT ${API.runtime(RUNTIME_ID)}`]: {
        body: { agentRuntime: createRuntime({ version: '3', status: 'UPDATING' }) },
      },
      [API.endpoints(RUNTIME_ID)]: { body: { endpoints: [createDefaultEndpoint()] } },
    });
    renderApp(`/bedrock-agentcore/agents/${RUNTIME_ID}/update`);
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
    expect(getRequestBodies(fetchMock, 'PUT', API.runtime(RUNTIME_ID))).toEqual([
      {
        description: 'Answers questions',
        containerUri: IMAGE_URI,
        roleArn: ROLE_ARN,
        networkMode: 'PUBLIC',
        serverProtocol: 'MCP',
        environmentVariables: { MODEL: 'haiku' },
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: RUNTIME_NAME })).toBeVisible();
  });
});
