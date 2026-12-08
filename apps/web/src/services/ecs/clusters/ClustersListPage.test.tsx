import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { clusterSummary } from './clusters-test-data';

const LIST_PATH = '/ecs/clusters';

describe('ClustersListPage', () => {
  it('should list the clusters with their counts, monitoring and default strategy', async () => {
    // Arrange
    mockApi({
      '/api/ecs/clusters': {
        body: {
          clusters: [
            clusterSummary('dev', {
              activeServicesCount: 2,
              pendingTasksCount: 1,
              runningTasksCount: 3,
              containerInsights: 'enhanced',
            }),
            clusterSummary('empty', { defaultCapacityProviderStrategy: [] }),
          ],
        },
      },
    });

    // Act
    renderApp(LIST_PATH);

    // Assert
    const devRow = (await screen.findByRole('link', { name: 'dev' })).closest('tr');
    expect(devRow).not.toBeNull();
    const devCells = within(devRow as HTMLElement);
    expect(devCells.getByText('1 Pending | 3 Running')).toBeInTheDocument();
    expect(
      devCells.getByText('Container Insights with enhanced observability'),
    ).toBeInTheDocument();
    expect(devCells.getByText('FARGATE')).toBeInTheDocument();
    const emptyRow = screen.getByRole('link', { name: 'empty' }).closest('tr') as HTMLElement;
    expect(within(emptyRow).getByText('No tasks running')).toBeInTheDocument();
    expect(within(emptyRow).getByText('No default found')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Clusters/ })).toHaveTextContent('(2)');
  });

  it('should filter the clusters by name', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      '/api/ecs/clusters': {
        body: { clusters: [clusterSummary('dev'), clusterSummary('prod')] },
      },
    });
    renderApp(LIST_PATH);
    await screen.findByRole('link', { name: 'dev' });

    // Act
    await user.type(screen.getByRole('searchbox', { name: 'Search clusters' }), 'prod');

    // Assert
    expect(screen.queryByRole('link', { name: 'dev' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'prod' })).toBeInTheDocument();
  });

  it('should offer Create cluster when there are no clusters', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ '/api/ecs/clusters': { body: { clusters: [] } } });
    renderApp(LIST_PATH);

    // Act
    await screen.findByText('No clusters');
    const createButtons = screen.getAllByRole('button', { name: 'Create cluster' });
    await user.click(createButtons[createButtons.length - 1] as HTMLElement);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Create cluster' })).toBeVisible();
  });

  it('should show the error when the clusters fail to load', async () => {
    // Arrange
    mockApi({
      '/api/ecs/clusters': {
        status: 503,
        body: errorBody('EMULATOR_UNREACHABLE', 'The emulator is not reachable.'),
      },
    });

    // Act
    renderApp(LIST_PATH);

    // Assert
    expect(await screen.findByText(/The emulator is not reachable\./)).toBeInTheDocument();
  });
});
