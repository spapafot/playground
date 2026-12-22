import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, lateRoute, mockApi, renderApp } from '../../../test/test-utils';
import {
  createHttpApiDetail,
  createHttpRoute,
  createHttpUrlIntegration,
  createLambdaIntegration,
} from '../apigateway-test-data';
import type { HttpRoute } from '../apigateway-types';

const api = createHttpApiDetail();
const ROUTES_PATH = `/apigateway/apis/http/${api.id}/routes`;
const API_PATH = `/api/apigateway/http-apis/${api.id}`;
const ROUTES_API_PATH = `${API_PATH}/routes`;
const lambdaRoute = createHttpRoute({ id: 'route01', integrationId: 'integ01' });
const httpRoute = createHttpRoute({
  id: 'route02',
  method: 'POST',
  path: '/proxy',
  integrationId: 'integ02',
});
const catchAllRoute = createHttpRoute({
  id: 'route03',
  method: null,
  path: '$default',
  integrationId: null,
});

function mockRoutesApi(routes: () => HttpRoute[]) {
  return mockApi({
    [API_PATH]: { body: { api } },
    [ROUTES_API_PATH]: () => ({ body: { routes: routes() } }),
    [`${API_PATH}/integrations`]: {
      body: { integrations: [createLambdaIntegration(), createHttpUrlIntegration()] },
    },
    [`${API_PATH}/stages`]: { body: { stages: [] } },
    [`${API_PATH}/authorizers`]: {
      body: {
        authorizers: [
          { id: 'auth01', name: 'cognito', type: 'JWT', identitySources: [], audiences: [] },
        ],
      },
    },
  });
}

describe('HttpRoutesPage', () => {
  it('should name the authorizer of a protected route', async () => {
    // Arrange
    mockRoutesApi(() => [createHttpRoute({ authorizationType: 'JWT', authorizerId: 'auth01' })]);

    // Act
    renderApp(ROUTES_PATH);

    // Assert
    expect(await screen.findByText('JWT (cognito)')).toBeInTheDocument();
  });

  it('should list the routes with their integration targets', async () => {
    // Arrange
    mockRoutesApi(() => [lambdaRoute, httpRoute, catchAllRoute]);

    // Act
    renderApp(ROUTES_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: 'orders-handler (Lambda)' })).toHaveAttribute(
      'href',
      '/lambda/functions/orders-handler',
    );
    expect(screen.getByText('https://example.com (HTTP)')).toBeInTheDocument();
    expect(screen.getByText('$default')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /^Routes/ })).toHaveTextContent('(3)');
    const sideNavigation = within(screen.getByRole('navigation', { name: 'Service navigation' }));
    expect(sideNavigation.getByRole('link', { name: 'Routes' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('should detach the integration of the selected route', async () => {
    // Arrange
    const user = userEvent.setup();
    let routes = [lambdaRoute];
    const fetchMock = mockApi({
      [API_PATH]: { body: { api } },
      [ROUTES_API_PATH]: () => ({ body: { routes } }),
      [`${API_PATH}/integrations`]: { body: { integrations: [createLambdaIntegration()] } },
      [`${API_PATH}/stages`]: { body: { stages: [] } },
      [`PATCH ${ROUTES_API_PATH}/route01`]: () => {
        routes = [{ ...lambdaRoute, id: 'route09', integrationId: null }];
        return { body: { route: routes[0] } };
      },
    });
    renderApp(ROUTES_PATH);
    await screen.findByRole('link', { name: 'orders-handler (Lambda)' });
    expect(screen.getByRole('button', { name: 'Detach integration' })).toBeDisabled();

    // Act
    await user.click(screen.getByRole('radio', { name: 'Select GET /orders' }));
    await user.click(screen.getByRole('button', { name: 'Detach integration' }));

    // Assert
    expect(
      await screen.findByText('Successfully detached the integration from GET /orders.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', `${ROUTES_API_PATH}/route01`)).toEqual([
      { integrationId: null },
    ]);
    expect(screen.queryByRole('link', { name: 'orders-handler (Lambda)' })).not.toBeInTheDocument();
  });

  it('should delete the selected route after confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    let routes = [lambdaRoute];
    const fetchMock = mockApi({
      [API_PATH]: { body: { api } },
      [ROUTES_API_PATH]: () => ({ body: { routes } }),
      [`${API_PATH}/integrations`]: lateRoute({ body: { integrations: [] } }),
      [`${API_PATH}/stages`]: { body: { stages: [] } },
      [`DELETE ${ROUTES_API_PATH}/route01`]: () => {
        routes = [];
        return { status: 204 };
      },
    });
    renderApp(ROUTES_PATH);
    await screen.findByText('GET /orders');

    // Act
    await user.click(screen.getByRole('radio', { name: 'Select GET /orders' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted route GET /orders.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', `${ROUTES_API_PATH}/route01`)).toHaveLength(1);
    expect(await screen.findByText('No routes')).toBeInTheDocument();
  });
});
