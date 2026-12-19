import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../test/test-utils';
import {
  createHttpApiDetail,
  createHttpRoute,
  createLambdaIntegration,
  createRestApiDetail,
  createRestResources,
} from './apigateway-test-data';

const httpApi = createHttpApiDetail({ name: 'orders-service-production' });
const HTTP_API_PATH = `/api/apigateway/http-apis/${httpApi.id}`;
const restApi = createRestApiDetail();
const REST_API_PATH = `/api/apigateway/rest-apis/${restApi.id}`;

function getSideNavigation() {
  return within(screen.getByRole('navigation', { name: 'Service navigation' }));
}

describe('API navigation', () => {
  it('should show the HTTP API sections in the side navigation with Routes active', async () => {
    // Arrange
    mockApi({
      [HTTP_API_PATH]: { body: { api: httpApi } },
      [`${HTTP_API_PATH}/routes`]: { body: { routes: [createHttpRoute()] } },
      [`${HTTP_API_PATH}/integrations`]: { body: { integrations: [createLambdaIntegration()] } },
    });

    // Act
    renderApp(`/apigateway/apis/http/${httpApi.id}/routes`);

    // Assert
    const sideNavigation = getSideNavigation();
    expect(
      await sideNavigation.findByRole('link', { name: `API: orders-service-...(${httpApi.id})` }),
    ).toHaveAttribute('href', `/apigateway/apis/http/${httpApi.id}`);
    expect(sideNavigation.getByRole('link', { name: 'Routes' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(sideNavigation.getByRole('link', { name: 'Throttling' })).toBeInTheDocument();
    expect(sideNavigation.getByRole('link', { name: 'Export' })).toHaveAttribute(
      'href',
      `/apigateway/apis/http/${httpApi.id}/export`,
    );
  });

  it('should name the API crumb "<name> (<id>)" and link it to Routes', async () => {
    // Arrange
    mockApi({
      [HTTP_API_PATH]: { body: { api: httpApi } },
      [`${HTTP_API_PATH}/stages`]: { body: { stages: [] } },
    });

    // Act
    renderApp(`/apigateway/apis/http/${httpApi.id}/stages`);

    // Assert
    const breadcrumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
    expect(
      await breadcrumbs.findByRole('link', { name: `orders-service-production (${httpApi.id})` }),
    ).toHaveAttribute('href', `/apigateway/apis/http/${httpApi.id}/routes`);
  });

  it('should open Resources from the REST API link with Resources active', async () => {
    // Arrange
    mockApi({
      [REST_API_PATH]: { body: { restApi } },
      [`${REST_API_PATH}/resources`]: { body: { resources: createRestResources() } },
    });

    // Act
    renderApp(`/apigateway/apis/rest/${restApi.id}`);

    // Assert
    expect(await screen.findByRole('navigation', { name: 'Resource tree' })).toBeVisible();
    const sideNavigation = getSideNavigation();
    expect(sideNavigation.getByRole('link', { name: 'Resources' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(
      await sideNavigation.findByRole('link', { name: `API: pets-api(${restApi.id})` }),
    ).toBeInTheDocument();
    const breadcrumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
    expect(
      await breadcrumbs.findByRole('link', { name: `pets-api (${restApi.id})` }),
    ).toBeInTheDocument();
  });
});
