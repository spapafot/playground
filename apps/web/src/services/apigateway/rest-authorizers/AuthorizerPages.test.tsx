import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createRestApiDetail, FUNCTION_ARN, lambdaFunctionOptions } from '../apigateway-test-data';
import type { RestAuthorizer, TestAuthorizerResult } from './rest-authorizers-types';

const restApi = createRestApiDetail();
const API_PATH = `/api/apigateway/rest-apis/${restApi.id}`;
const AUTHORIZERS_API_PATH = `${API_PATH}/authorizers`;
const PAGE = `/apigateway/apis/rest/${restApi.id}/authorizers`;
const POOL_ARN = 'arn:aws:cognito-idp:us-east-1:000000000000:userpool/us-east-1_pool01';

const tokenAuthorizer: RestAuthorizer = {
  id: 'auth01',
  name: 'token-check',
  type: 'TOKEN',
  functionArn: FUNCTION_ARN,
  credentials: null,
  identitySource: 'method.request.header.Authorization',
  identityValidationExpression: null,
  resultTtlInSeconds: 300,
  providerArns: [],
};

const testResult: TestAuthorizerResult = {
  clientStatus: 0,
  latency: 12,
  log: 'Execution log for request test-request',
  principalId: 'user-1',
  policy: '{"Version":"2012-10-17","Statement":[{"Effect":"Allow"}]}',
  claims: {},
};

function mockAuthorizerApi(
  authorizers: RestAuthorizer[] = [tokenAuthorizer],
  overrides: Parameters<typeof mockApi>[0] = {},
) {
  return mockApi({
    [API_PATH]: { body: { restApi } },
    [AUTHORIZERS_API_PATH]: { body: { authorizers } },
    [`POST ${AUTHORIZERS_API_PATH}`]: { status: 201, body: { authorizer: tokenAuthorizer } },
    [`PUT ${AUTHORIZERS_API_PATH}/auth01`]: { body: { authorizer: tokenAuthorizer } },
    [`DELETE ${AUTHORIZERS_API_PATH}/auth01`]: { status: 204 },
    [`POST ${AUTHORIZERS_API_PATH}/auth01/test`]: { body: { result: testResult } },
    '/api/lambda/functions': { body: { functions: lambdaFunctionOptions } },
    '/api/cognito/user-pools': {
      body: { userPools: [{ id: 'us-east-1_pool01', name: 'customers' }] },
    },
    ...overrides,
  });
}

describe('Authorizers page', () => {
  it('should list the authorizers with their type and caching', async () => {
    // Arrange
    mockAuthorizerApi();

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('token-check')).toBeInTheDocument();
    expect(screen.getByText('Lambda (Token)')).toBeInTheDocument();
    expect(screen.getByText('orders-handler')).toBeInTheDocument();
    expect(screen.getByText('300 seconds')).toBeInTheDocument();
  });

  it('should delete the selected authorizer and keep the success message', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAuthorizerApi();
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: /token-check/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Authorizer token-check was deleted.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${AUTHORIZERS_API_PATH}/auth01`)).toHaveLength(1);
  });

  it('should test the authorizer with a token', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAuthorizerApi();
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: /token-check/ }));
    await user.click(screen.getByRole('button', { name: 'Test authorizer' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.type(dialog.getByRole('textbox', { name: 'Header: Authorization' }), 'allow');
    await user.click(dialog.getByRole('button', { name: 'Test authorizer' }));

    // Assert
    expect(await dialog.findByText('user-1')).toBeInTheDocument();
    expect(dialog.getByText('200')).toBeInTheDocument();
    expect(dialog.getByText('Policy')).toBeInTheDocument();
    expect(dialog.getByText('Log')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${AUTHORIZERS_API_PATH}/auth01/test`)).toEqual([
      { headers: { Authorization: 'allow' }, stageVariables: {} },
    ]);
  });
});

describe('Authorizer form page', () => {
  it('should create a request authorizer with two identity sources', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAuthorizerApi([]);
    renderApp(`${PAGE}/create`);
    await screen.findByRole('heading', { name: 'Create authorizer' });

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Authorizer name' }), 'request-check');
    await user.type(screen.getByRole('combobox', { name: /Lambda function/ }), 'orders-handler');
    await user.click(screen.getByRole('radio', { name: /^Request/ }));
    await user.type(screen.getByRole('textbox', { name: 'Key 1' }), 'x-user');
    await user.click(screen.getByRole('button', { name: 'Add identity source' }));
    await user.click(screen.getByRole('button', { name: /Identity source type 2/ }));
    await user.click(await screen.findByRole('option', { name: 'Query string' }));
    await user.type(screen.getByRole('textbox', { name: 'Key 2' }), 'tenant');
    await user.click(screen.getByRole('button', { name: 'Create authorizer' }));

    // Assert
    expect(await screen.findByText('Successfully created authorizer request-check.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', AUTHORIZERS_API_PATH)).toEqual([
      {
        name: 'request-check',
        type: 'REQUEST',
        functionArn: FUNCTION_ARN,
        grantPermission: true,
        credentials: null,
        identitySource: 'method.request.header.x-user, method.request.querystring.tenant',
        identityValidationExpression: '',
        resultTtlInSeconds: 300,
        providerArns: [],
      },
    ]);
  });

  it('should create a Cognito authorizer with a user pool', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAuthorizerApi([]);
    renderApp(`${PAGE}/create`);
    await screen.findByRole('heading', { name: 'Create authorizer' });

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Authorizer name' }), 'pool-check');
    await user.click(screen.getByRole('radio', { name: /^Cognito/ }));
    await user.click(screen.getByRole('button', { name: /Cognito user pools/ }));
    await user.click(await screen.findByRole('option', { name: /customers/ }));
    await user.type(screen.getByRole('textbox', { name: 'Token source' }), 'Authorization');
    await user.click(screen.getByRole('button', { name: 'Create authorizer' }));

    // Assert
    expect(await screen.findByText('Successfully created authorizer pool-check.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', AUTHORIZERS_API_PATH)).toEqual([
      expect.objectContaining({
        type: 'COGNITO_USER_POOLS',
        functionArn: null,
        identitySource: 'method.request.header.Authorization',
        providerArns: [POOL_ARN],
      }),
    ]);
  });

  it('should refuse a taken name, a missing function and a bad TTL', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAuthorizerApi();
    renderApp(`${PAGE}/create`);
    await screen.findByRole('heading', { name: 'Create authorizer' });

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Authorizer name' }), 'token-check');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'TTL' }), {
      target: { value: '4000' },
    });
    await user.click(screen.getByRole('button', { name: 'Create authorizer' }));

    // Assert
    expect(
      await screen.findByText('An authorizer named token-check already exists in this API.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Choose a Lambda function or enter its ARN.')).toBeInTheDocument();
    expect(screen.getByText('Enter a TTL from 1 to 3600 seconds.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', AUTHORIZERS_API_PATH)).toHaveLength(0);
  });

  it('should save an edited authorizer with caching turned off', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAuthorizerApi();
    renderApp(`${PAGE}/auth01/edit`);
    await screen.findByRole('heading', { name: 'Edit authorizer token-check' });

    // Act
    await user.click(screen.getByRole('checkbox', { name: /Turn on/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated authorizer token-check.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${AUTHORIZERS_API_PATH}/auth01`)).toEqual([
      { resultTtlInSeconds: 0 },
    ]);
  });

  it('should send nothing when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAuthorizerApi();
    renderApp(`${PAGE}/auth01/edit`);
    await screen.findByRole('heading', { name: 'Edit authorizer token-check' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('button', { name: 'Create authorizer' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${AUTHORIZERS_API_PATH}/auth01`)).toEqual([]);
  });

  it('should open with the state that is stored now, not with the one of the list', async () => {
    // Arrange
    const user = userEvent.setup();
    let stored = tokenAuthorizer;
    const fetchMock = mockAuthorizerApi([tokenAuthorizer], {
      [AUTHORIZERS_API_PATH]: () => ({ body: { authorizers: [stored] } }),
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('radio', { name: /token-check/ }));
    stored = { ...tokenAuthorizer, identityValidationExpression: '^Bearer', resultTtlInSeconds: 0 };

    // Act
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const name = await screen.findByRole('textbox', { name: 'Authorizer name' });
    expect(screen.getByRole('textbox', { name: 'Token validation' })).toHaveValue('^Bearer');
    await user.type(name, '-2');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated authorizer token-check-2.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${AUTHORIZERS_API_PATH}/auth01`)).toEqual([
      { name: 'token-check-2' },
    ]);
  });

  it('should keep the typed identity source when another one was added, and save it again', async () => {
    // Arrange
    const user = userEvent.setup();
    const opened: RestAuthorizer = {
      ...tokenAuthorizer,
      type: 'REQUEST',
      functionArn: FUNCTION_ARN.replace('orders-handler', '${stageVariables.fn}'),
      identitySource: 'method.request.header.A',
    };
    const added = 'method.request.header.A, method.request.header.B';
    const fetchMock = mockAuthorizerApi([], {
      ...changedElsewhere({
        read: AUTHORIZERS_API_PATH,
        save: `PUT ${AUTHORIZERS_API_PATH}/auth01`,
        before: { authorizers: [opened] },
        after: { authorizers: [{ ...opened, identitySource: added }] },
        saved: { body: { authorizer: opened } },
      }),
    });
    renderApp(`${PAGE}/auth01/edit`);
    const source = await screen.findByDisplayValue('A');
    fireEvent.change(source, { target: { value: 'Mine' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(new RegExp(`${added} now, with a TTL`))).toBeInTheDocument();
    expect(source).toHaveValue('Mine');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated authorizer token-check.')).toBeVisible();
    const identitySource = 'method.request.header.Mine';
    expect(getRequestBodies(fetchMock, 'PUT', `${AUTHORIZERS_API_PATH}/auth01`)).toEqual([
      { identitySource, loaded: { identitySource: opened.identitySource } },
      { identitySource, loaded: { identitySource: added } },
    ]);
  });

  it('should say that user pools added elsewhere stay when the token source changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const cognitoAuthorizer: RestAuthorizer = {
      ...tokenAuthorizer,
      type: 'COGNITO_USER_POOLS',
      functionArn: null,
      providerArns: [POOL_ARN],
    };
    mockAuthorizerApi([], {
      ...changedElsewhere({
        read: AUTHORIZERS_API_PATH,
        save: `PUT ${AUTHORIZERS_API_PATH}/auth01`,
        before: { authorizers: [cognitoAuthorizer] },
        after: {
          authorizers: [
            {
              ...cognitoAuthorizer,
              identitySource: 'method.request.header.Elsewhere',
              providerArns: [POOL_ARN, `${POOL_ARN}2`],
            },
          ],
        },
      }),
    });
    renderApp(`${PAGE}/auth01/edit`);
    const source = await screen.findByRole('textbox', { name: 'Token source' });
    fireEvent.change(source, { target: { value: 'Mine' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(/User pools that were added or removed elsewhere stay that way\./),
    ).toBeVisible();
  });

  it('should show a not-found state for an unknown authorizer', async () => {
    // Arrange
    mockAuthorizerApi();

    // Act
    renderApp(`${PAGE}/gone01/edit`);

    // Assert
    expect(await screen.findByText('Authorizer not found')).toBeInTheDocument();
  });
});
