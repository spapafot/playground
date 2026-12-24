import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { clusterApiUrl, clusterDetail, clusterSummary, serviceSummary } from './clusters-test-data';

const CLUSTER_PATH = '/ecs/clusters/dev';

function clusterRoutes(extra: Parameters<typeof mockApi>[0] = {}) {
  return {
    [clusterApiUrl('dev')]: {
      body: {
        cluster: clusterDetail('dev', {
          activeServicesCount: 1,
          runningTasksCount: 1,
          containerInsights: 'enabled',
          tags: { team: 'web', 'aws:cloudformation:stack-name': 'stack' },
        }),
      },
    },
    [clusterApiUrl('dev', '/services')]: {
      body: { services: [serviceSummary('dev', 'api', { taskDefinition: 'web:2' })] },
    },
    ...extra,
  };
}

describe('ClusterPage', () => {
  it('should show the overview and the services tab', async () => {
    // Arrange
    mockApi(clusterRoutes());

    // Act
    renderApp(CLUSTER_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'dev' })).toBeInTheDocument();
    expect(await screen.findByText('Cluster overview')).toBeInTheDocument();
    expect(screen.getByText('Container Insights')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'api' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'web:2' })).toHaveAttribute(
      'href',
      '/ecs/task-definitions/web/2',
    );
    expect(screen.getByText('1/1 Tasks running')).toBeInTheDocument();
  });

  it('should open the tab named in the URL and keep the tab in the URL', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(clusterRoutes());
    renderApp(`${CLUSTER_PATH}?tab=infrastructure`);
    expect(await screen.findByText('Capacity providers')).toBeInTheDocument();
    expect(screen.getAllByText('FARGATE_SPOT').length).toBeGreaterThan(0);

    // Act
    await user.click(screen.getByRole('tab', { name: 'Tags' }));

    // Assert
    expect(await screen.findByRole('button', { name: 'Manage tags' })).toBeInTheDocument();
    expect(screen.getByText('web')).toBeInTheDocument();
  });

  it('should show the saved settings on the Configuration tab', async () => {
    // Arrange
    mockApi({
      [clusterApiUrl('dev')]: {
        body: {
          cluster: clusterDetail('dev', {
            executeCommand: {
              kmsKeyId: 'alias/exec',
              logging: 'OVERRIDE',
              cloudWatchLogGroupName: '/ecs/exec',
              s3BucketName: null,
              s3KeyPrefix: null,
            },
            managedStorage: { kmsKeyId: 'alias/storage', fargateEphemeralStorageKmsKeyId: null },
            defaultNamespace: 'internal',
          }),
        },
      },
    });

    // Act
    renderApp(`${CLUSTER_PATH}?tab=configuration`);

    // Assert
    expect(await screen.findByText('Cluster configuration')).toBeInTheDocument();
    const valueOf = (label: string) =>
      screen.getByText(label).closest('dt')?.nextElementSibling?.textContent;
    expect(valueOf('Default Service Connect namespace')).toBe('internal');
    expect(valueOf('Managed storage')).toBe('alias/storage');
    expect(valueOf('Fargate ephemeral storage')).toBe('AWS owned key');
    expect(valueOf('Logging')).toBe('Override');
    expect(screen.getByRole('link', { name: '/ecs/exec' })).toBeInTheDocument();
  });

  it('should save the user tags and keep the aws: tags out of the editor', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      clusterRoutes({ [`PUT ${clusterApiUrl('dev', '/tags')}`]: { status: 204 } }),
    );
    renderApp(`${CLUSTER_PATH}?tab=tags`);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = screen.getByRole('dialog', { name: 'Manage tags' });
    await user.click(within(dialog).getByRole('button', { name: 'Add tag' }));
    const keyInputs = within(dialog).getAllByPlaceholderText('Enter key');
    await user.type(keyInputs[keyInputs.length - 1] as HTMLElement, 'env');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Tags of dev have been updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', clusterApiUrl('dev', '/tags'))).toEqual([
      { tags: { team: 'web', env: '' } },
    ]);
  });

  it('should show why the tags were refused only until Manage tags is closed', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The tag value is not valid.';
    mockApi(
      clusterRoutes({
        [`PUT ${clusterApiUrl('dev', '/tags')}`]: {
          status: 400,
          body: errorBody('InvalidParameterException', message),
        },
      }),
    );
    renderApp(`${CLUSTER_PATH}?tab=tags`);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Manage tags' }));
    await user.type(dialog.getByPlaceholderText('Enter value'), '-2');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    await expectErrorInDialog('Manage tags', { header: 'Failed to update tags', message });
    expect(dialog.getByPlaceholderText('Enter value')).toHaveValue('web-2');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Manage tags' }));

    // Assert
    expect(screen.getByPlaceholderText('Enter value')).toHaveValue('web');
    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });

  it('should say a service was deleted from the list, once the list has lost its row', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi(
      clusterRoutes({
        [clusterApiUrl('dev', '/services')]: () => ({
          body: { services: isDeleted ? [] : [serviceSummary('dev', 'api')] },
        }),
        [`DELETE ${clusterApiUrl('dev', '/services/api?force=false')}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
        // The list drops the row while this query is still on its way
        '/api/ecs/clusters': lateRoute({ body: { clusters: [clusterSummary('dev')] } }),
        [clusterApiUrl('dev')]: lateRoute({ body: { cluster: clusterDetail('dev') } }),
      }),
    );
    renderApp(CLUSTER_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select api' }));
    await user.click(screen.getByRole('button', { name: 'Delete service' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete api?' });

    // Act
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Service api has been deleted.')).toBeInTheDocument();
    expect(screen.getByText('No services')).toBeInTheDocument();
  });

  it('should delete the cluster after typing delete and go back to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      clusterRoutes({
        [`DELETE ${clusterApiUrl('dev')}`]: { status: 204 },
        '/api/ecs/clusters': { body: { clusters: [clusterSummary('prod')] } },
      }),
    );
    renderApp(CLUSTER_PATH);
    await user.click(await screen.findByRole('button', { name: 'Delete cluster' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete dev?' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Cluster dev has been deleted.')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'prod' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', clusterApiUrl('dev'))).toHaveLength(1);
  });

  it("should keep the delete dialog open with the emulator's message on a conflict", async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      clusterRoutes({
        [`DELETE ${clusterApiUrl('dev')}`]: {
          status: 409,
          body: errorBody('CONFLICT', 'The Cluster cannot be deleted while Services are active.'),
        },
      }),
    );
    renderApp(CLUSTER_PATH);
    await user.click(await screen.findByRole('button', { name: 'Delete cluster' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete dev?' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await within(dialog).findByText('The Cluster cannot be deleted while Services are active.'),
    ).toBeInTheDocument();
  });

  it('should say the cluster does not exist on a 404', async () => {
    // Arrange
    mockApi({
      [clusterApiUrl('gone')]: {
        status: 404,
        body: errorBody('NOT_FOUND', 'The cluster gone does not exist.'),
      },
    });

    // Act
    renderApp('/ecs/clusters/gone');

    // Assert
    expect(await screen.findByText('Cluster not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View clusters' })).toHaveAttribute(
      'href',
      '/ecs/clusters',
    );
  });
});
