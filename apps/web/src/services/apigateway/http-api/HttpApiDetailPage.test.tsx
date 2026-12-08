import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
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
      [`${API_PATH}/tags`]: { body: { tags: {} } },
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
    const stagesTable = within(await screen.findByRole('table', { name: /Stages for/ }));
    expect(await stagesTable.findByText(`${api.apiEndpoint}/dev`)).toBeInTheDocument();
    expect(stagesTable.getByText('Disabled')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Stages for orders-api/ })).toHaveTextContent('(2)');
  });

  it('should list the tags of the API and replace them through Manage tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [API_PATH]: { body: { api } },
      [`${API_PATH}/stages`]: { body: { stages: [] } },
      [`${API_PATH}/tags`]: { body: { tags: { env: 'dev', team: 'core' } } },
      [`PUT ${API_PATH}/tags`]: { status: 204 },
    });
    renderApp(DETAIL_PATH);
    expect(await screen.findByRole('heading', { name: /^Tags/ })).toHaveTextContent('(2)');

    // Act
    await user.click(screen.getByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });
    await user.click(within(dialog).getAllByRole('button', { name: 'Remove' })[1]!);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the tags of ${api.name}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${API_PATH}/tags`)).toEqual([
      { tags: { env: 'dev' } },
    ]);
  });

  it('should show a not-found state for an API that does not exist', async () => {
    // Arrange
    mockApi({
      [API_PATH]: {
        status: 404,
        body: errorBody('NotFoundException', 'Invalid API identifier specified'),
      },
      [`${API_PATH}/stages`]: { body: { stages: [] } },
      [`${API_PATH}/tags`]: { status: 404, body: errorBody('NotFoundException', 'Not found') },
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
