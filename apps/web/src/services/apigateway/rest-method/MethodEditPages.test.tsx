import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createMockMethod,
  createRestApiDetail,
  createRestMethodDetail,
  createRestResources,
} from '../apigateway-test-data';
import type { RestMethodDetail } from '../apigateway-types';
import type { RestAuthorizer } from '../rest-authorizers/rest-authorizers-types';

const restApi = createRestApiDetail();
const API_PATH = `/api/apigateway/rest-apis/${restApi.id}`;
const METHOD_API_PATH = `${API_PATH}/resources/pet001/methods/GET`;
const METHOD_PAGE = `/apigateway/apis/rest/${restApi.id}/resources/pet001/methods/GET`;

const cognitoAuthorizer: RestAuthorizer = {
  id: 'cog001',
  name: 'pool-check',
  type: 'COGNITO_USER_POOLS',
  functionArn: null,
  credentials: null,
  identitySource: 'method.request.header.Authorization',
  identityValidationExpression: null,
  resultTtlInSeconds: 300,
  providerArns: ['arn:aws:cognito-idp:us-east-1:000000000000:userpool/us-east-1_pool'],
};

function mockEditApi(method: RestMethodDetail = createRestMethodDetail(createMockMethod())) {
  return mockApi({
    [API_PATH]: { body: { restApi } },
    [`${API_PATH}/resources`]: { body: { resources: createRestResources() } },
    [`${API_PATH}/authorizers`]: { body: { authorizers: [cognitoAuthorizer] } },
    [`${API_PATH}/models`]: {
      body: {
        models: [
          {
            id: 'm1',
            name: 'Empty',
            description: null,
            contentType: 'application/json',
            schema: '{}',
          },
        ],
      },
    },
    [METHOD_API_PATH]: { body: { method } },
    [`PUT ${METHOD_API_PATH}/method-request`]: { body: { method } },
    [`PUT ${METHOD_API_PATH}/integration-request`]: { body: { method } },
    [`POST ${METHOD_API_PATH}/method-responses`]: { body: { method } },
    [`POST ${METHOD_API_PATH}/integration-responses`]: { body: { method } },
    [`PUT ${METHOD_API_PATH}/integration-responses/200`]: { body: { method } },
  });
}

async function chooseOption(label: string, option: string): Promise<void> {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: new RegExp(label) }));
  await user.click(await screen.findByRole('option', { name: new RegExp(option) }));
}

describe('Edit method request page', () => {
  it('should save a Cognito authorizer with scopes, a validator and a query string', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi(
      createRestMethodDetail(createMockMethod(), {
        requestParameters: { 'method.request.path.petId': true },
      }),
    );
    renderApp(`${METHOD_PAGE}/edit-method-request`);
    await screen.findByRole('heading', { name: 'Edit method request' });

    // Act
    await chooseOption('Authorization', 'pool-check');
    await user.type(await screen.findByRole('textbox', { name: 'Authorization scopes' }), 'email');
    await chooseOption('Request validator', 'Validate body, query string');
    await user.click(screen.getByText('URL query string parameters'));
    await user.click(screen.getByRole('button', { name: 'Add query string' }));
    await user.type(screen.getByRole('textbox', { name: 'Name 1' }), 'expand');
    await user.click(screen.getByRole('checkbox', { name: 'Required' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the method request of GET /pets/{petId}.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${METHOD_API_PATH}/method-request`)).toEqual([
      {
        authorizationType: 'COGNITO_USER_POOLS',
        authorizerId: 'cog001',
        authorizationScopes: ['email'],
        apiKeyRequired: false,
        requestValidator: 'BODY_AND_PARAMETERS',
        operationName: '',
        requestParameters: {
          'method.request.path.petId': true,
          'method.request.querystring.expand': true,
        },
        requestModels: {},
      },
    ]);
  });

  it('should refuse a query string name with a space', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi();
    renderApp(`${METHOD_PAGE}/edit-method-request`);
    await screen.findByRole('heading', { name: 'Edit method request' });

    // Act
    await user.click(screen.getByText('URL query string parameters'));
    await user.click(screen.getByRole('button', { name: 'Add query string' }));
    await user.type(screen.getByRole('textbox', { name: 'Name 1' }), 'two words');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('Enter a name without spaces or the characters . & = ? #.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${METHOD_API_PATH}/method-request`)).toHaveLength(0);
  });
});

describe('Edit integration request page', () => {
  it('should save the timeout, a header mapping and a changed template', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi();
    renderApp(`${METHOD_PAGE}/edit-integration-request`);
    await screen.findByRole('heading', { name: 'Edit integration request' });

    // Act
    const timeout = screen.getByRole('spinbutton', { name: 'Integration timeout' });
    await user.clear(timeout);
    await user.type(timeout, '5000');
    await user.click(screen.getByText('URL request headers parameters'));
    await user.click(screen.getAllByRole('button', { name: 'Add parameter' })[2]!);
    await user.type(screen.getByRole('textbox', { name: 'Name 1' }), 'x-source');
    await user.type(screen.getByRole('textbox', { name: 'Mapped from 1' }), "'console'");
    fireEvent.change(screen.getByRole('textbox', { name: 'Template body' }), {
      target: { value: '{"statusCode": 201}' },
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the integration request of GET /pets/{petId}.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${METHOD_API_PATH}/integration-request`)).toEqual([
      {
        integration: { type: 'mock' },
        timeoutInMillis: 5000,
        passthroughBehavior: 'WHEN_NO_MATCH',
        contentHandling: null,
        requestParameters: { 'integration.request.header.x-source': "'console'" },
        requestTemplates: { 'application/json': '{"statusCode": 201}' },
      },
    ]);
  });

  it('should refuse a timeout above the limit', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi();
    renderApp(`${METHOD_PAGE}/edit-integration-request`);
    await screen.findByRole('heading', { name: 'Edit integration request' });

    // Act
    const timeout = screen.getByRole('spinbutton', { name: 'Integration timeout' });
    await user.clear(timeout);
    await user.type(timeout, '30000');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('Enter a timeout from 50 to 29000 milliseconds.'),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PUT', `${METHOD_API_PATH}/integration-request`),
    ).toHaveLength(0);
  });
});

describe('Response form pages', () => {
  it('should create a method response with a header and a model', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi();
    renderApp(`${METHOD_PAGE}/method-responses/create`);
    await screen.findByRole('heading', { name: 'Create method response' });

    // Act
    await user.type(screen.getByRole('textbox', { name: 'HTTP status code' }), '404');
    await user.click(screen.getByRole('button', { name: 'Add header' }));
    await user.type(screen.getByRole('textbox', { name: 'Header name 1' }), 'X-Reason');
    await user.click(screen.getByRole('button', { name: 'Create response' }));

    // Assert
    expect(
      await screen.findByText('Successfully created method response 404.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${METHOD_API_PATH}/method-responses`)).toEqual([
      {
        statusCode: '404',
        headers: { 'X-Reason': false },
        models: { 'application/json': 'Empty' },
      },
    ]);
  });

  it('should refuse a status code that already has a method response', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi();
    renderApp(`${METHOD_PAGE}/method-responses/create`);
    await screen.findByRole('heading', { name: 'Create method response' });

    // Act
    await user.type(screen.getByRole('textbox', { name: 'HTTP status code' }), '200');
    await user.click(screen.getByRole('button', { name: 'Create response' }));

    // Assert
    expect(
      await screen.findByText('A response for status code 200 already exists.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${METHOD_API_PATH}/method-responses`)).toHaveLength(
      0,
    );
  });

  it('should save an integration response with a pattern and a header mapping', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditApi();
    renderApp(`${METHOD_PAGE}/integration-responses/200/edit`);
    await screen.findByRole('heading', { name: 'Edit integration response 200' });

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Selection pattern' }), '2\\d{{2}');
    await user.click(screen.getByRole('button', { name: 'Add header mapping' }));
    await user.type(screen.getByRole('textbox', { name: 'Response header 1' }), 'X-Mock');
    await user.type(screen.getByRole('textbox', { name: 'Mapping value 1' }), "'yes'");
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated integration response 200.'),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PUT', `${METHOD_API_PATH}/integration-responses/200`),
    ).toEqual([
      {
        selectionPattern: '2\\d{2}',
        contentHandling: null,
        headerMappings: { 'X-Mock': "'yes'" },
        templates: {},
      },
    ]);
  });

  it('should show a not-found state for a status code without a response', async () => {
    // Arrange
    mockEditApi();

    // Act
    renderApp(`${METHOD_PAGE}/integration-responses/418/edit`);

    // Assert
    expect(await screen.findByText('Response not found')).toBeInTheDocument();
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'Back to the method' }),
    ).toHaveAttribute('href', `${METHOD_PAGE}?tab=integration-response`);
  });
});
