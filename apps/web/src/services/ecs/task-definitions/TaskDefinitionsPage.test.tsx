import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';

const LIST_PATH = '/ecs/task-definitions';

describe('TaskDefinitionsPage', () => {
  it('should show the captured empty state when there are no families', async () => {
    // Arrange
    mockApi({ '/api/ecs/task-definitions?status=ACTIVE': { body: { families: [] } } });

    // Act
    renderApp(LIST_PATH);

    // Assert
    expect(await screen.findByText('No task definitions')).toBeInTheDocument();
    expect(screen.getByText('No task definitions to display.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Task definitions/ })).toHaveTextContent(
      '(0)',
    );
  });

  it('should list families with the status of their last revision', async () => {
    // Arrange
    mockApi({
      '/api/ecs/task-definitions?status=ACTIVE': {
        body: {
          families: [
            { family: 'web', latestRevision: 3, status: 'ACTIVE', latestActiveRevision: 3 },
            { family: 'worker', latestRevision: 1, status: 'ACTIVE', latestActiveRevision: 1 },
          ],
        },
      },
    });

    // Act
    renderApp(LIST_PATH);

    // Assert
    const link = await screen.findByRole('link', { name: 'web' });
    expect(link).toHaveAttribute('href', '/ecs/task-definitions/web');
    expect(screen.getByRole('link', { name: 'worker' })).toBeInTheDocument();
    expect(screen.getAllByText('ACTIVE')).toHaveLength(2);
  });

  it('should load the inactive families when the status filter changes', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      '/api/ecs/task-definitions?status=ACTIVE': { body: { families: [] } },
      '/api/ecs/task-definitions?status=INACTIVE': {
        body: {
          families: [
            { family: 'old', latestRevision: 2, status: 'INACTIVE', latestActiveRevision: null },
          ],
        },
      },
    });
    renderApp(LIST_PATH);
    await screen.findByText('No task definitions');

    // Act
    await user.click(screen.getByRole('button', { name: /Filter status/ }));
    await user.click(await screen.findByRole('option', { name: 'Inactive' }));

    // Assert
    expect(await screen.findByRole('link', { name: 'old' })).toBeInTheDocument();
    expect(screen.getByText('INACTIVE')).toBeInTheDocument();
  });

  it('should ask for an active cluster before Run task', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      '/api/ecs/task-definitions?status=ACTIVE': {
        body: {
          families: [
            { family: 'web', latestRevision: 2, status: 'ACTIVE', latestActiveRevision: 2 },
          ],
        },
      },
      '/api/ecs/clusters': {
        body: {
          clusters: [
            { clusterName: 'prod', clusterArn: 'arn:prod', status: 'ACTIVE' },
            { clusterName: 'gone', clusterArn: 'arn:gone', status: 'INACTIVE' },
          ],
        },
      },
    });
    renderApp(LIST_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select web' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Deploy' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Run task' }));

    // Assert
    const dialog = await screen.findByRole('dialog', { name: 'Choose a cluster' });
    await user.click(within(dialog).getByRole('button', { name: /Existing cluster/ }));
    expect(await within(dialog).findByRole('option', { name: 'prod' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('option', { name: 'gone' })).not.toBeInTheDocument();
  });
});
