import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { createHttpApiDetail, createHttpStage } from '../apigateway-test-data';

const api = createHttpApiDetail();
const DETAIL_PATH = `/apigateway/apis/http/${api.id}`;
const API_PATH = `/api/apigateway/http-apis/${api.id}`;

describe('HttpApiDetailPage', () => {
  it('should show the API details with the default endpoint and the stages with invoke URLs', async () => {
    // Arrange
    const devStage = createHttpStage({ name: 'dev', autoDeploy: false });
    mockApi({
      [API_PATH]: { body: { api } },
      [`${API_PATH}/stages`]: { body: { stages: [createHttpStage(), devStage] } },
    });

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'orders-api' })).toBeVisible();
    const sideNavigation = within(screen.getByRole('navigation', { name: 'Service navigation' }));
    expect(
      await sideNavigation.findByRole('link', { name: `API: orders-api(${api.id})` }),
    ).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('API ID').parentElement).toHaveTextContent(api.id);
    expect(screen.getByText('IPv4')).toBeInTheDocument();
    const stagesTable = within(await screen.findByRole('table'));
    expect(await stagesTable.findByText(`${api.apiEndpoint}/dev`)).toBeInTheDocument();
    expect(stagesTable.getByText('Disabled')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Stages for orders-api/ })).toHaveTextContent('(2)');
  });

  it('should show a not-found state for an API that does not exist', async () => {
    // Arrange
    mockApi({
      [API_PATH]: {
        status: 404,
        body: errorBody('NotFoundException', 'Invalid API identifier specified'),
      },
      [`${API_PATH}/stages`]: { body: { stages: [] } },
    });

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    expect(await screen.findByText('API not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to APIs' })).toHaveAttribute(
      'href',
      '/apigateway/apis',
    );
  });
});
