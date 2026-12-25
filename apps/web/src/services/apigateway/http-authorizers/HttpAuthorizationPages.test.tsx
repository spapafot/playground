import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createHttpApiDetail,
  createHttpRoute,
  FUNCTION_ARN,
  lambdaFunctionOptions,
} from '../apigateway-test-data';
import type { HttpRoute } from '../apigateway-types';
import { createJwtAuthorizer, createLambdaAuthorizer, ISSUER } from './http-authorizers-test-data';
import type { HttpAuthorizer } from './http-authorizers-types';

const api = createHttpApiDetail();
const API_PATH = `/api/apigateway/http-apis/${api.id}`;
const AUTHORIZERS_API_PATH = `${API_PATH}/authorizers`;
const PAGE = `/apigateway/apis/http/${api.id}/authorization`;
const jwtAuthorizer = createJwtAuthorizer();
const lambdaAuthorizer = createLambdaAuthorizer();
const openRoute = createHttpRoute({ id: 'route01', path: '/orders' });
const jwtRoute = createHttpRoute({
  id: 'route02',
  path: '/profile',
  authorizationType: 'JWT',
  authorizerId: 'auth01',
  authorizationScopes: ['profile.read'],
});

function mockAuthorizationApi(
  authorizers: HttpAuthorizer[] = [jwtAuthorizer, lambdaAuthorizer],
  routes: HttpRoute[] = [openRoute, jwtRoute],
  overrides: Parameters<typeof mockApi>[0] = {},
) {
  return mockApi({
    [API_PATH]: { body: { api } },
    [`${API_PATH}/routes`]: { body: { routes } },
    [`${API_PATH}/stages`]: { body: { stages: [] } },
    [AUTHORIZERS_API_PATH]: { body: { authorizers } },
    [`POST ${AUTHORIZERS_API_PATH}`]: { status: 201, body: { authorizer: jwtAuthorizer } },
    [`PUT ${AUTHORIZERS_API_PATH}/auth01`]: { body: { authorizer: jwtAuthorizer } },
    [`PUT ${AUTHORIZERS_API_PATH}/auth02`]: { body: { authorizer: lambdaAuthorizer } },
    [`DELETE ${AUTHORIZERS_API_PATH}/auth01`]: { status: 204 },
    [`PUT ${API_PATH}/routes/route01/authorization`]: { body: { route: openRoute } },
    [`PUT ${API_PATH}/routes/route02/authorization`]: { body: { route: jwtRoute } },
    '/api/lambda/functions': { body: { functions: lambdaFunctionOptions } },
    '/api/cognito/user-pools': {
      body: { userPools: [{ id: 'us-east-1_pool01', name: 'customers' }] },
    },
    ...overrides,
  });
}

describe('Authorization page', () => {
  describe('Attach authorizers to routes', () => {
    it('should show the authorization of each route', async () => {
      // Arrange
      mockAuthorizationApi();

      // Act
      renderApp(PAGE);

      // Assert
      expect(await screen.findByText('JWT (cognito)')).toBeInTheDocument();
      expect(screen.getByText('profile.read')).toBeInTheDocument();
      expect(screen.getByText('None')).toBeInTheDocument();
    });

    it('should attach a JWT authorizer with scopes to a route', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockAuthorizationApi();
      renderApp(PAGE);
      await user.click(await screen.findByRole('radio', { name: /GET \/orders/ }));
      await user.click(screen.getByRole('button', { name: 'Edit authorization' }));
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      await user.click(dialog.getByRole('button', { name: /Authorization/ }));
      await user.click(await dialog.findByRole('option', { name: /cognito/ }));
      fireEvent.change(dialog.getByRole('textbox', { name: /Authorization scopes/ }), {
        target: { value: 'orders.read orders.write' },
      });
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText('Successfully updated the authorization of GET /orders.'),
      ).toBeInTheDocument();
      expect(
        getRequestBodies(fetchMock, 'PUT', `${API_PATH}/routes/route01/authorization`),
      ).toEqual([
        {
          authorizationType: 'JWT',
          authorizerId: 'auth01',
          scopes: ['orders.read', 'orders.write'],
          loaded: { authorizationType: 'NONE', authorizerId: null, scopes: [] },
        },
      ]);
    });

    it('should send nothing when the authorization stays the same', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockAuthorizationApi();
      renderApp(PAGE);
      await user.click(await screen.findByRole('radio', { name: /GET \/profile/ }));
      await user.click(screen.getByRole('button', { name: 'Edit authorization' }));
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(
        getRequestBodies(fetchMock, 'PUT', `${API_PATH}/routes/route02/authorization`),
      ).toEqual([]);
    });

    it('should keep the choice when the route was protected elsewhere, and save it again', async () => {
      // Arrange
      const user = userEvent.setup();
      const routes = [openRoute, jwtRoute];
      const fetchMock = mockAuthorizationApi(undefined, routes, {
        ...changedElsewhere({
          read: `${API_PATH}/routes`,
          save: `PUT ${API_PATH}/routes/route01/authorization`,
          before: { routes },
          after: { routes: [{ ...openRoute, authorizationType: 'AWS_IAM' }, jwtRoute] },
          saved: { body: { route: openRoute } },
        }),
      });
      renderApp(PAGE);
      await user.click(await screen.findByRole('radio', { name: /GET \/orders/ }));
      await user.click(screen.getByRole('button', { name: 'Edit authorization' }));
      const dialog = within(await screen.findByRole('dialog'));
      await user.click(dialog.getByRole('button', { name: /Authorization/ }));
      await user.click(await dialog.findByRole('option', { name: /allow-header/ }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Save' }));
      expect(await dialog.findByText(/It is now IAM\./)).toBeInTheDocument();
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText('Successfully updated the authorization of GET /orders.');
      const edited = { authorizationType: 'CUSTOM', authorizerId: 'auth02', scopes: [] };
      expect(
        getRequestBodies(fetchMock, 'PUT', `${API_PATH}/routes/route01/authorization`),
      ).toEqual([
        {
          ...edited,
          loaded: { authorizationType: 'NONE', authorizerId: null, scopes: [] },
        },
        {
          ...edited,
          loaded: { authorizationType: 'AWS_IAM', authorizerId: null, scopes: [] },
        },
      ]);
    });

    it('should open a route again without authorizer or scopes', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockAuthorizationApi();
      renderApp(PAGE);
      await user.click(await screen.findByRole('radio', { name: /GET \/profile/ }));
      await user.click(screen.getByRole('button', { name: 'Edit authorization' }));
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      await user.click(dialog.getByRole('button', { name: /Authorization/ }));
      await user.click(await dialog.findByRole('option', { name: /None/ }));
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText('Successfully updated the authorization of GET /profile.');
      expect(
        getRequestBodies(fetchMock, 'PUT', `${API_PATH}/routes/route02/authorization`),
      ).toEqual([
        {
          authorizationType: 'NONE',
          authorizerId: null,
          scopes: [],
          loaded: { authorizationType: 'JWT', authorizerId: 'auth01', scopes: ['profile.read'] },
        },
      ]);
    });
  });

  describe('Manage authorizers', () => {
    it('should list the authorizers with their issuer or function', async () => {
      // Arrange
      mockAuthorizationApi();

      // Act
      renderApp(`${PAGE}?tab=manage`);

      // Assert
      expect(await screen.findByText(ISSUER)).toBeInTheDocument();
      expect(screen.getByText('orders-handler')).toBeInTheDocument();
      expect(screen.getByText('Lambda')).toBeInTheDocument();
    });

    it('should delete the selected authorizer and keep the success message', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockAuthorizationApi();
      renderApp(`${PAGE}?tab=manage`);
      await user.click(await screen.findByRole('radio', { name: /cognito/ }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog'));
      await user.type(dialog.getByRole('textbox'), 'delete');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Authorizer cognito was deleted.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', `${AUTHORIZERS_API_PATH}/auth01`)).toHaveLength(
        1,
      );
    });
  });
});

describe('HTTP authorizer form page', () => {
  it('should create a JWT authorizer for a Cognito user pool', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAuthorizationApi([]);
    renderApp(`${PAGE}/create`);
    await screen.findByRole('heading', { name: 'Create authorizer' });

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'cognito');
    await user.type(screen.getByRole('combobox', { name: 'Issuer URL' }), ISSUER);
    fireEvent.change(screen.getByRole('textbox', { name: 'Audience' }), {
      target: { value: 'client01\nclient02' },
    });
    await user.click(screen.getByRole('button', { name: 'Create authorizer' }));

    // Assert
    expect(await screen.findByText('Successfully created authorizer cognito.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', AUTHORIZERS_API_PATH)).toEqual([
      {
        type: 'JWT',
        name: 'cognito',
        identitySource: '$request.header.Authorization',
        issuer: ISSUER,
        audiences: ['client01', 'client02'],
      },
    ]);
  });

  it('should create a Lambda authorizer with simple responses and caching', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAuthorizationApi([]);
    renderApp(`${PAGE}/create`);
    await screen.findByRole('heading', { name: 'Create authorizer' });

    // Act
    await user.click(screen.getByRole('radio', { name: /^Lambda/ }));
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'allow-header');
    await user.type(screen.getByRole('combobox', { name: /Lambda function/ }), 'orders-handler');
    await user.click(screen.getByRole('checkbox', { name: /Turn on/ }));
    await user.click(screen.getByRole('button', { name: 'Create authorizer' }));

    // Assert
    expect(await screen.findByText('Successfully created authorizer allow-header.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', AUTHORIZERS_API_PATH)).toEqual([
      {
        type: 'REQUEST',
        name: 'allow-header',
        functionArn: FUNCTION_ARN,
        grantPermission: true,
        payloadFormatVersion: '2.0',
        simpleResponses: true,
        identitySources: ['$request.header.Authorization'],
        resultTtlInSeconds: 300,
      },
    ]);
  });

  it('should refuse a taken name, an http issuer and a missing audience', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAuthorizationApi();
    renderApp(`${PAGE}/create`);
    await screen.findByRole('heading', { name: 'Create authorizer' });

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'cognito');
    await user.type(screen.getByRole('combobox', { name: 'Issuer URL' }), 'http://issuer');
    await user.click(screen.getByRole('button', { name: 'Create authorizer' }));

    // Assert
    expect(
      await screen.findByText('An authorizer named cognito already exists in this API.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Enter the issuer as an https:// URL.')).toBeInTheDocument();
    expect(
      screen.getByText('Enter at least one audience, such as an app client ID.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', AUTHORIZERS_API_PATH)).toHaveLength(0);
  });

  it('should save an edited Lambda authorizer with payload format 1.0 and no caching', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAuthorizationApi();
    renderApp(`${PAGE}/auth02/edit`);
    await screen.findByRole('heading', { name: 'Edit authorizer allow-header' });

    // Act
    await user.click(screen.getByRole('radio', { name: /^1\.0/ }));
    await user.click(screen.getByRole('checkbox', { name: /Turn on/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated authorizer allow-header.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${AUTHORIZERS_API_PATH}/auth02`)).toEqual([
      { payloadFormatVersion: '1.0', simpleResponses: false, resultTtlInSeconds: 0 },
    ]);
  });

  it('should send an added audience with the audiences that the form was opened with', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAuthorizationApi();
    renderApp(`${PAGE}/auth01/edit`);
    const audience = await screen.findByRole('textbox', { name: 'Audience' });

    // Act
    fireEvent.change(audience, {
      target: { value: [...jwtAuthorizer.audiences, 'client09'].join('\n') },
    });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated authorizer cognito.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${AUTHORIZERS_API_PATH}/auth01`)).toEqual([
      {
        audiences: [...jwtAuthorizer.audiences, 'client09'],
        loaded: { audiences: jwtAuthorizer.audiences },
      },
    ]);
  });

  it('should say that audiences added elsewhere stay when the identity source changed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockAuthorizationApi(undefined, undefined, {
      ...changedElsewhere({
        read: AUTHORIZERS_API_PATH,
        save: `PUT ${AUTHORIZERS_API_PATH}/auth01`,
        before: { authorizers: [jwtAuthorizer] },
        after: {
          authorizers: [
            {
              ...jwtAuthorizer,
              identitySources: ['$request.header.Elsewhere'],
              audiences: [...jwtAuthorizer.audiences, 'elsewhere'],
            },
          ],
        },
      }),
    });
    renderApp(`${PAGE}/auth01/edit`);
    const source = await screen.findByRole('textbox', { name: /Identity source/ });
    fireEvent.change(source, { target: { value: '$request.header.Mine' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(/Audiences that were added or removed elsewhere stay that way\./),
    ).toBeVisible();
  });

  it('should save the caching with its identity sources after they were removed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAuthorizationApi(undefined, undefined, {
      ...changedElsewhere({
        read: AUTHORIZERS_API_PATH,
        save: `PUT ${AUTHORIZERS_API_PATH}/auth02`,
        before: { authorizers: [lambdaAuthorizer] },
        after: {
          authorizers: [{ ...lambdaAuthorizer, identitySources: [], resultTtlInSeconds: 0 }],
        },
        saved: { body: { authorizer: lambdaAuthorizer } },
      }),
    });
    renderApp(`${PAGE}/auth02/edit`);
    const ttl = await screen.findByRole('spinbutton', { name: 'TTL' });
    fireEvent.change(ttl, { target: { value: '60' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/It has no identity sources now, without/)).toBeInTheDocument();
    expect(ttl).toHaveValue(60);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated authorizer allow-header.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${AUTHORIZERS_API_PATH}/auth02`)).toEqual([
      { resultTtlInSeconds: 60 },
      {
        resultTtlInSeconds: 60,
        identitySources: lambdaAuthorizer.identitySources,
        loaded: { identitySources: [] },
      },
    ]);
  });

  it('should send changed identity sources with the stored ones', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAuthorizationApi();
    renderApp(`${PAGE}/auth02/edit`);
    const sources = await screen.findByRole('textbox', { name: /Identity sources/ });

    // Act
    fireEvent.change(sources, { target: { value: '$request.header.Mine' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated authorizer allow-header.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${AUTHORIZERS_API_PATH}/auth02`)).toEqual([
      {
        identitySources: ['$request.header.Mine'],
        loaded: { identitySources: lambdaAuthorizer.identitySources },
      },
    ]);
  });

  it('should close unchanged with a stored cache that has no identity source', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAuthorizationApi([
      createLambdaAuthorizer({
        identitySources: [],
        functionArn: FUNCTION_ARN.replace('orders-handler', '${stageVariables.fn}'),
      }),
    ]);
    renderApp(`${PAGE}/auth02/edit`);
    await screen.findByRole('heading', { name: 'Edit authorizer allow-header' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Authorization' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${AUTHORIZERS_API_PATH}/auth02`)).toEqual([]);
  });

  it('should show a not-found state for an unknown authorizer', async () => {
    // Arrange
    mockAuthorizationApi();

    // Act
    renderApp(`${PAGE}/missing/edit`);

    // Assert
    expect(await screen.findByText('Authorizer not found')).toBeInTheDocument();
  });
});
