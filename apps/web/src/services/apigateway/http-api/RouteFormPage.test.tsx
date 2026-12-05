import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createHttpApiDetail,
  createHttpRoute,
  createLambdaIntegration,
} from '../apigateway-test-data';

const api = createHttpApiDetail();
const API_PATH = `/api/apigateway/http-apis/${api.id}`;
const ROUTES_API_PATH = `${API_PATH}/routes`;
const route = createHttpRoute({ id: 'route01', integrationId: 'integ01' });

function mockRouteFormApi() {
  return mockApi({
    [API_PATH]: { body: { api } },
    [ROUTES_API_PATH]: { body: { routes: [route] } },
    [`POST ${ROUTES_API_PATH}`]: {
      status: 201,
      body: { route: createHttpRoute({ id: 'route02', method: 'POST', path: '/items/{id}' }) },
    },
    [`PATCH ${ROUTES_API_PATH}/route01`]: {
      body: { route: { ...route, routeKey: 'PUT /orders', method: 'PUT' } },
    },
    [`${API_PATH}/integrations`]: { body: { integrations: [createLambdaIntegration()] } },
    [`${API_PATH}/stages`]: { body: { stages: [] } },
  });
}

describe('CreateRoutePage', () => {
  it('should create a route with the chosen method, path and integration', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockRouteFormApi();
    renderApp(`/apigateway/apis/http/${api.id}/routes/create`);

    // Act
    await user.click(await screen.findByRole('button', { name: /Method/ }));
    await user.click(await screen.findByRole('option', { name: 'POST' }));
    await user.type(screen.getByRole('textbox', { name: 'Path' }), '/items/{{id}');
    await user.click(screen.getByRole('button', { name: /Integration/ }));
    await user.click(await screen.findByRole('option', { name: /orders-handler \(Lambda\)/ }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Successfully created route POST /items/{id}.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', ROUTES_API_PATH)).toEqual([
      { method: 'POST', path: '/items/{id}', integrationId: 'integ01' },
    ]);
  });

  it('should refuse a path that does not start with a slash', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockRouteFormApi();
    renderApp(`/apigateway/apis/http/${api.id}/routes/create`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Path' }), 'orders');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText(/The path must start with "\/"/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ROUTES_API_PATH)).toHaveLength(0);
  });
});

describe('EditRoutePage', () => {
  it('should prefill the route and send only the route key when the integration is unchanged', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockRouteFormApi();
    renderApp(`/apigateway/apis/http/${api.id}/routes/route01/edit`);
    const pathInput = await screen.findByRole('textbox', { name: 'Path' });
    expect(pathInput).toHaveValue('/orders');

    // Act
    await user.click(screen.getByRole('button', { name: /Method/ }));
    await user.click(await screen.findByRole('option', { name: 'PUT' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully updated route PUT /orders.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', `${ROUTES_API_PATH}/route01`)).toEqual([
      { method: 'PUT', path: '/orders' },
    ]);
  });

  it('should show a not-found state for a route that does not exist', async () => {
    // Arrange
    mockRouteFormApi();

    // Act
    renderApp(`/apigateway/apis/http/${api.id}/routes/missing/edit`);

    // Assert
    expect(await screen.findByText('Route not found')).toBeInTheDocument();
  });
});
