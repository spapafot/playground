import { screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { clusterApiUrl, clusterDetail } from './clusters-test-data';

const CREATE_PATH = '/ecs/clusters/create';
const CREATE_API = 'POST /api/ecs/clusters';

function baseRoutes(extra: Parameters<typeof mockApi>[0] = {}) {
  return {
    '/api/kms/keys?manager=customer': { body: { keys: [] } },
    '/api/ecs/clusters': { body: { clusters: [] } },
    ...extra,
  };
}

describe('CreateClusterPage', () => {
  it('should prefill a generated name and offer Fargate only', async () => {
    // Arrange
    mockApi(baseRoutes());

    // Act
    renderApp(CREATE_PATH);

    // Assert
    const nameInput = await screen.findByRole('textbox', { name: 'Cluster name' });
    expect((nameInput as HTMLInputElement).value).toMatch(/^[a-z]+-[a-z]+-[a-z0-9]{6}$/);
    expect(screen.getByText('Fargate only')).toBeInTheDocument();
    // Captured: only "Create cluster" after the service crumb, with no "Clusters" in between
    const breadcrumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
    expect(breadcrumbs.getAllByText('Create cluster').length).toBeGreaterThan(0);
    expect(breadcrumbs.queryByText('Clusters')).not.toBeInTheDocument();
  });

  it('should refuse a name with spaces without calling the API', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(baseRoutes());
    renderApp(CREATE_PATH);
    const nameInput = await screen.findByRole('textbox', { name: 'Cluster name' });
    await user.clear(nameInput);
    await user.type(nameInput, 'dev cluster');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findAllByText(/^Cluster name must be 1 to 255 characters/),
    ).not.toHaveLength(0);
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(getRequestBodies(fetchMock, 'POST', '/api/ecs/clusters')).toHaveLength(0);
  });

  it('should create the cluster with Container Insights and tags and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const created = clusterDetail('dev', { containerInsights: 'enhanced', tags: { team: 'a' } });
    const fetchMock = mockApi(
      baseRoutes({
        [CREATE_API]: { status: 201, body: { cluster: created } },
        [clusterApiUrl('dev')]: { body: { cluster: created } },
        [clusterApiUrl('dev', '/services')]: { body: { services: [] } },
      }),
    );
    renderApp(CREATE_PATH);
    const nameInput = await screen.findByRole('textbox', { name: 'Cluster name' });
    await user.clear(nameInput);
    await user.type(nameInput, 'dev');
    await user.click(screen.getByRole('button', { name: /^Monitoring/ }));
    await user.click(screen.getByRole('radio', { name: /^Container Insights with enhanced/ }));
    await user.click(screen.getByRole('button', { name: /^Tags/ }));
    await user.click(screen.getByRole('button', { name: 'Add tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');
    await user.type(screen.getByPlaceholderText('Enter value'), 'a');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText('Cluster dev has been created successfully.'),
    ).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'dev' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', '/api/ecs/clusters')).toEqual([
      {
        clusterName: 'dev',
        containerInsights: 'enhanced',
        executeCommand: {
          kmsKeyId: null,
          logging: 'DEFAULT',
          cloudWatchLogGroupName: null,
          s3BucketName: null,
          s3KeyPrefix: null,
        },
        managedStorage: null,
        defaultNamespace: null,
        tags: { team: 'a' },
      },
    ]);
  });

  it('should ask for a log target when ECS Exec logging is overridden', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(baseRoutes());
    renderApp(CREATE_PATH);
    await screen.findByRole('textbox', { name: 'Cluster name' });
    await user.click(screen.getByRole('button', { name: /^Monitoring/ }));
    await user.click(screen.getByRole('radio', { name: /^Override/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText('Enter a CloudWatch log group, an Amazon S3 bucket, or both.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', '/api/ecs/clusters')).toHaveLength(0);
  });

  it('should show in a flash that the emulator is full, and stay on the form', async () => {
    // Arrange: what the API makes of "this emulator holds at most 64 clusters; delete one before creating another"
    const message =
      'The emulator holds at most 64 clusters, and deleted ones count too. Only a new emulator, which starts empty, clears them.';
    const user = userEvent.setup();
    mockApi(
      baseRoutes({
        [CREATE_API]: { status: 400, body: errorBody('LimitExceededException', message) },
      }),
    );
    renderApp(CREATE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Failed to create cluster')).toBeInTheDocument();
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Create cluster' })).toBeInTheDocument();
  });

  it('should show at the name that a cluster with it already exists', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      baseRoutes({
        [CREATE_API]: {
          status: 409,
          body: errorBody('ClusterAlreadyExistsException', 'A cluster named dev already exists.'),
        },
      }),
    );
    renderApp(CREATE_PATH);
    const nameInput = await screen.findByRole('textbox', { name: 'Cluster name' });
    await user.clear(nameInput);
    await user.type(nameInput, 'dev');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    await waitFor(() =>
      expect(nameInput).toHaveAccessibleDescription(/A cluster named dev already exists\./),
    );
    await waitFor(() => expect(nameInput).toHaveFocus());
    expect(screen.queryByText('Failed to create cluster')).not.toBeInTheDocument();
    await user.type(nameInput, '2');
    expect(nameInput).not.toHaveAccessibleDescription(/already exists/);
    expect(screen.getByRole('heading', { level: 1, name: 'Create cluster' })).toBeInTheDocument();
  });
});
