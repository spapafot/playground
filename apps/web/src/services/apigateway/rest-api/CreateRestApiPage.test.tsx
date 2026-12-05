import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createRestApiDetail, createRestResources } from '../apigateway-test-data';

const CREATE_PATH = '/apigateway/apis/create/rest';
const REST_APIS_API_PATH = '/api/apigateway/rest-apis';
const restApi = createRestApiDetail({ name: 'pets-api' });
const REST_API_API_PATH = `${REST_APIS_API_PATH}/${restApi.id}`;

function mockCreateApi(createStatus = 201) {
  return mockApi({
    [`POST ${REST_APIS_API_PATH}`]:
      createStatus === 201
        ? { status: 201, body: { restApi } }
        : { status: createStatus, body: errorBody('BadRequestException', 'Invalid name.') },
    [REST_API_API_PATH]: { body: { restApi } },
    [`${REST_API_API_PATH}/resources`]: { body: { resources: createRestResources() } },
  });
}

async function chooseOption(
  user: ReturnType<typeof userEvent.setup>,
  selectName: RegExp,
  optionName: string,
): Promise<void> {
  await user.click(screen.getByRole('button', { name: selectName }));
  await user.click(await screen.findByRole('option', { name: optionName }));
}

describe('CreateRestApiPage', () => {
  it('should show the captured fields with Regional and IPv4 selected', async () => {
    // Arrange
    mockCreateApi();

    // Act
    renderApp(CREATE_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: /Create REST API/ })).toBeVisible();
    expect(screen.getByRole('radio', { name: /New API/ })).toBeChecked();
    expect(screen.getByPlaceholderText('My REST API')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Endpoint type/ })).toHaveTextContent('Regional');
    expect(screen.getByText('Choose a security policy')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /^IPv4/ })).toBeChecked();
  });

  it('should create the API with the chosen settings and open its resources', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(CREATE_PATH);
    await user.type(await screen.findByPlaceholderText('My REST API'), 'pets-api');
    await user.type(screen.getByRole('textbox', { name: /^Description/ }), 'Pet store');
    await chooseOption(user, /^Endpoint type/, 'Edge-optimized');
    await chooseOption(user, /^Security policy/, 'TLS_1_2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create API' }));

    // Assert
    expect(
      await screen.findByText(`Successfully created REST API pets-api (${restApi.id}).`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', REST_APIS_API_PATH)).toEqual([
      {
        name: 'pets-api',
        description: 'Pet store',
        endpointType: 'EDGE',
        ipAddressType: 'ipv4',
        securityPolicy: 'TLS_1_2',
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: 'pets-api' })).toBeVisible();
  });

  it('should switch a Private API to Dualstack', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(CREATE_PATH);
    await user.type(await screen.findByPlaceholderText('My REST API'), 'internal');

    // Act
    await chooseOption(user, /^Endpoint type/, 'Private');
    // Checked before the submit, which leaves the form as soon as the create answers
    expect(screen.getByRole('radio', { name: /^Dualstack/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Create API' }));

    // Assert
    await screen.findByRole('heading', { level: 1, name: 'pets-api' });
    expect(getRequestBodies(fetchMock, 'POST', REST_APIS_API_PATH)).toEqual([
      { name: 'internal', endpointType: 'PRIVATE', ipAddressType: 'dualstack' },
    ]);
  });

  it('should ask for a name instead of sending an empty one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(CREATE_PATH);
    await screen.findByPlaceholderText('My REST API');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create API' }));

    // Assert
    expect(await screen.findByText('Enter an API name.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', REST_APIS_API_PATH)).toHaveLength(0);
  });

  it('should report a failed create and stay on the form', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi(400);
    renderApp(CREATE_PATH);
    await user.type(await screen.findByPlaceholderText('My REST API'), 'pets-api');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create API' }));

    // Assert
    expect(await screen.findByText('Failed to create REST API')).toBeInTheDocument();
    expect(screen.getByText('Invalid name.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Create REST API/ })).toBeVisible();
  });
});
