import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createRestApiDetail, createRestResources } from '../apigateway-test-data';

const restApi = createRestApiDetail();
const API_PATH = `/api/apigateway/rest-apis/${restApi.id}`;
const RESOURCES_API_PATH = `${API_PATH}/resources`;
const createPath = (parentId: string) =>
  `/apigateway/apis/rest/${restApi.id}/resources/${parentId}/create-resource`;

function mockCreateResourceApi(createStatus = 201) {
  return mockApi({
    [API_PATH]: { body: { restApi } },
    [RESOURCES_API_PATH]: { body: { resources: createRestResources() } },
    [`POST ${RESOURCES_API_PATH}`]:
      createStatus === 201
        ? {
            status: 201,
            body: {
              resource: {
                id: 'new001',
                parentId: 'pets01',
                pathPart: 'owners',
                path: '/pets/owners',
                methods: [],
              },
            },
          }
        : {
            status: createStatus,
            body: errorBody('ConflictException', 'Another resource has this name.'),
          },
  });
}

describe('CreateResourcePage', () => {
  it('should create a resource under the parent it was opened from', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateResourceApi();
    renderApp(createPath('pets01'));
    expect(await screen.findByRole('button', { name: /^Resource path/ })).toHaveTextContent(
      '/pets',
    );

    // Act
    await user.type(screen.getByPlaceholderText('my-resource'), 'owners');
    await user.click(screen.getByRole('button', { name: 'Create resource' }));

    // Assert
    expect(
      await screen.findByText('Resource /pets/owners created successfully.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RESOURCES_API_PATH)).toEqual([
      { parentId: 'pets01', pathPart: 'owners' },
    ]);
  });

  it('should propose {proxy+} for a proxy resource', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateResourceApi();
    renderApp(createPath('root01'));
    await screen.findByPlaceholderText('my-resource');

    // Act
    await user.click(screen.getByRole('checkbox', { name: /^Proxy resource/ }));
    await user.click(screen.getByRole('button', { name: 'Create resource' }));

    // Assert
    expect(screen.getByPlaceholderText('my-resource')).toHaveValue('{proxy+}');
    await screen.findByText('Resource /{proxy+} created successfully.');
    expect(getRequestBodies(fetchMock, 'POST', RESOURCES_API_PATH)).toEqual([
      { parentId: 'root01', pathPart: '{proxy+}' },
    ]);
  });

  it('should refuse a name with a space or a proxy name without a plus sign', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateResourceApi();
    renderApp(createPath('root01'));
    const nameInput = await screen.findByPlaceholderText('my-resource');

    // Act
    await user.type(nameInput, 'my items');
    await user.click(screen.getByRole('button', { name: 'Create resource' }));

    // Assert
    expect(await screen.findByText(/^Use letters, numbers and the characters/)).toBeVisible();
    await user.click(screen.getByRole('checkbox', { name: /^Proxy resource/ }));
    await user.clear(nameInput);
    await user.type(nameInput, '{{id}');
    expect(await screen.findByText(/^A proxy resource name is a greedy/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', RESOURCES_API_PATH)).toHaveLength(0);
  });

  it('should report a name that already exists', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateResourceApi(409);
    renderApp(createPath('root01'));

    // Act
    await user.type(await screen.findByPlaceholderText('my-resource'), 'pets');
    await user.click(screen.getByRole('button', { name: 'Create resource' }));

    // Assert
    expect(await screen.findByText('Failed to create resource')).toBeInTheDocument();
    expect(screen.getByText('Another resource has this name.')).toBeInTheDocument();
  });
});
