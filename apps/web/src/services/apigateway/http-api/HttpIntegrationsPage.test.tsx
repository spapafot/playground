import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import {
  createHttpApiDetail,
  createHttpRoute,
  createHttpUrlIntegration,
  createLambdaIntegration,
  FUNCTION_ARN,
  lambdaFunctionOptions,
} from '../apigateway-test-data';

const api = createHttpApiDetail();
const API_PATH = `/api/apigateway/http-apis/${api.id}`;
const INTEGRATIONS_API_PATH = `${API_PATH}/integrations`;
const ROUTES_API_PATH = `${API_PATH}/routes`;
const unattachedRoute = createHttpRoute({ id: 'route05', path: '/reports', integrationId: null });

describe('HttpIntegrationsPage', () => {
  it('should list the integrations with their type and attached routes', async () => {
    // Arrange
    mockApi({
      [API_PATH]: { body: { api } },
      [INTEGRATIONS_API_PATH]: {
        body: { integrations: [createLambdaIntegration(), createHttpUrlIntegration()] },
      },
      [ROUTES_API_PATH]: { body: { routes: [createHttpRoute()] } },
    });

    // Act
    renderApp(`/apigateway/apis/http/${api.id}/integrations`);

    // Assert
    const table = within(await screen.findByRole('table', { name: 'Integrations' }));
    expect(await table.findByRole('link', { name: 'orders-handler' })).toBeInTheDocument();
    expect(table.getByText('Lambda function')).toBeInTheDocument();
    expect(table.getByText('HTTP URI')).toBeInTheDocument();
    expect(table.getByText('GET /orders')).toBeInTheDocument();
    expect(table.getByText('https://example.com')).toBeInTheDocument();
  });

  it('should confirm the deletion after the refreshed list no longer has the integration', async () => {
    // Arrange
    const user = userEvent.setup();
    let integrations = [createLambdaIntegration(), createHttpUrlIntegration()];
    mockApi({
      [API_PATH]: { body: { api } },
      [INTEGRATIONS_API_PATH]: () => ({ body: { integrations } }),
      [ROUTES_API_PATH]: lateRoute({ body: { routes: [] } }),
      [`DELETE ${INTEGRATIONS_API_PATH}/integ01`]: () => {
        integrations = integrations.filter((integration) => integration.id !== 'integ01');
        return { status: 204 };
      },
    });
    renderApp(`/apigateway/apis/http/${api.id}/integrations`);
    await screen.findByRole('link', { name: 'orders-handler' });

    // Act
    await user.click(screen.getByRole('radio', { name: 'Select orders-handler (Lambda)' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText('Successfully deleted integration orders-handler (Lambda).'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('should report the conflict when an attached integration cannot be deleted', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [API_PATH]: { body: { api } },
      [INTEGRATIONS_API_PATH]: { body: { integrations: [createLambdaIntegration()] } },
      [ROUTES_API_PATH]: { body: { routes: [createHttpRoute()] } },
      [`DELETE ${INTEGRATIONS_API_PATH}/integ01`]: {
        status: 409,
        body: errorBody('ConflictException', 'Cannot delete Integration because it is referenced'),
      },
    });
    renderApp(`/apigateway/apis/http/${api.id}/integrations`);
    await screen.findByRole('link', { name: 'orders-handler' });

    // Act
    await user.click(screen.getByRole('radio', { name: 'Select orders-handler (Lambda)' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(/Detach it from these routes first/)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText('Failed to delete integration orders-handler (Lambda)'),
    ).toBeInTheDocument();
  });
});

describe('CreateIntegrationPage', () => {
  it('should create a Lambda integration with the permission and attach it to the chosen route', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [API_PATH]: { body: { api } },
      [ROUTES_API_PATH]: { body: { routes: [unattachedRoute] } },
      [INTEGRATIONS_API_PATH]: { body: { integrations: [] } },
      '/api/lambda/functions': { body: { functions: lambdaFunctionOptions } },
      [`POST ${INTEGRATIONS_API_PATH}`]: {
        status: 201,
        body: { integration: createLambdaIntegration({ id: 'integ09' }) },
      },
      [`PATCH ${ROUTES_API_PATH}/route05`]: {
        body: { route: { ...unattachedRoute, integrationId: 'integ09' } },
      },
    });
    renderApp(`/apigateway/apis/http/${api.id}/integrations/create`);

    // Act
    await user.click(await screen.findByRole('button', { name: /Route/ }));
    await user.click(await screen.findByRole('option', { name: 'GET /reports' }));
    await user.type(screen.getByRole('combobox', { name: /Lambda function/ }), 'orders-handler');
    expect(
      screen.getByRole('checkbox', {
        name: 'Grant API Gateway permission to invoke your Lambda function',
      }),
    ).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Successfully created integration integ09.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', INTEGRATIONS_API_PATH)).toEqual([
      { type: 'lambda', functionArn: FUNCTION_ARN, grantPermission: true },
    ]);
    expect(getRequestBodies(fetchMock, 'PATCH', `${ROUTES_API_PATH}/route05`)).toEqual([
      { integrationId: 'integ09' },
    ]);
  });

  it('should create an HTTP URI integration without a route', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [API_PATH]: { body: { api } },
      [ROUTES_API_PATH]: { body: { routes: [] } },
      [INTEGRATIONS_API_PATH]: { body: { integrations: [] } },
      '/api/lambda/functions': { body: { functions: [] } },
      [`POST ${INTEGRATIONS_API_PATH}`]: {
        status: 201,
        body: { integration: createHttpUrlIntegration() },
      },
    });
    renderApp(`/apigateway/apis/http/${api.id}/integrations/create`);

    // Act
    await user.click(await screen.findByRole('button', { name: /Integration type/ }));
    await user.click(await screen.findByRole('option', { name: 'HTTP URI' }));
    await user.type(screen.getByRole('textbox', { name: 'URL endpoint' }), 'https://example.com');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    await screen.findByText('Successfully created integration integ02.');
    expect(getRequestBodies(fetchMock, 'POST', INTEGRATIONS_API_PATH)).toEqual([
      { type: 'http', method: 'ANY', url: 'https://example.com' },
    ]);
  });
});
