import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createRepository, registryInfo, repositoryApiUrl } from '../ecr-test-data';

const CREATE_PATH = '/ecr/private-registry/repositories/create';
const CREATE_API = 'POST /api/ecr/repositories';

function baseRoutes(extra: Parameters<typeof mockApi>[0] = {}) {
  return {
    '/api/ecr/registry': { body: { registry: registryInfo } },
    '/api/kms/keys': { body: { keys: [] } },
    ...extra,
  };
}

describe('CreateRepositoryPage', () => {
  it('should show the registry prefix, the counter and the default settings', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(baseRoutes());
    renderApp(CREATE_PATH);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Repository name' }), 'web');

    // Assert
    expect(await screen.findByText('127.0.0.1:9297/')).toBeInTheDocument();
    expect(
      screen.getByText(/^3 out of 256 characters maximum \(2 minimum\)\./),
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /^Mutable/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /^AES-256/ })).toBeChecked();
    expect(
      screen.getByText(
        "The encryption settings for a repository can't be changed once the repository is created.",
      ),
    ).toBeInTheDocument();
  });

  it('should refuse a name that does not start with a lowercase letter', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(baseRoutes());
    renderApp(CREATE_PATH);
    await user.type(await screen.findByRole('textbox', { name: 'Repository name' }), '1web');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText('The name must start with a lowercase letter.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', '/api/ecr/repositories')).toHaveLength(0);
  });

  it('should create an immutable KMS repository with its filters and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const created = createRepository('team/app', { tagMutability: 'IMMUTABLE' });
    const fetchMock = mockApi(
      baseRoutes({
        [CREATE_API]: { status: 201, body: { repository: created } },
        [repositoryApiUrl('team/app')]: { body: { repository: created } },
        [repositoryApiUrl('team/app', '/images')]: { body: { images: [] } },
      }),
    );
    renderApp(CREATE_PATH);
    await user.type(await screen.findByRole('textbox', { name: 'Repository name' }), 'team/app');
    await user.click(screen.getByRole('radio', { name: /^Immutable/ }));
    await user.type(screen.getByRole('textbox', { name: 'Immutable tag exclusions' }), 'dev-*');
    await user.click(screen.getByRole('button', { name: 'Add filter' }));
    // A filter typed but not added yet is sent too
    await user.type(screen.getByRole('textbox', { name: 'Immutable tag exclusions' }), 'qa');
    await user.click(screen.getByRole('radio', { name: /^AWS KMS/ }));
    await user.click(screen.getByRole('checkbox', { name: /Scan on push$/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText('Successfully created private repository, team/app.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', '/api/ecr/repositories')).toEqual([
      {
        name: 'team/app',
        tagMutability: 'IMMUTABLE',
        exclusionFilters: ['dev-*', 'qa'],
        encryptionType: 'KMS',
        kmsKey: 'alias/aws/ecr',
        scanOnPush: true,
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: 'team/app' })).toBeInTheDocument();
  });

  it('should send no filters when the filter field is empty', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      baseRoutes({
        [CREATE_API]: { status: 409, body: errorBody('RepositoryAlreadyExistsException', 'taken') },
      }),
    );
    renderApp(CREATE_PATH);
    await user.type(await screen.findByRole('textbox', { name: 'Repository name' }), 'web');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Failed to create repository')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', '/api/ecr/repositories')).toEqual([
      {
        name: 'web',
        tagMutability: 'MUTABLE',
        exclusionFilters: [],
        encryptionType: 'AES256',
        scanOnPush: false,
      },
    ]);
  });

  it('should ask for a key and send a customer managed one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(baseRoutes());
    renderApp(CREATE_PATH);
    await user.type(await screen.findByRole('textbox', { name: 'Repository name' }), 'web');
    await user.click(screen.getByRole('radio', { name: /^AWS KMS/ }));
    const keyField = screen.getByRole('combobox', { name: 'AWS KMS key' });
    await user.clear(keyField);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findAllByText('Choose a key or enter its ARN or alias.')).toHaveLength(2);
    expect(getRequestBodies(fetchMock, 'POST', '/api/ecr/repositories')).toHaveLength(0);

    // Act
    await user.type(keyField, 'alias/images');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', '/api/ecr/repositories')).toMatchObject([
        { encryptionType: 'KMS', kmsKey: 'alias/images' },
      ]),
    );
  });

  it('should refuse to add a filter with three wildcards', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(baseRoutes());
    renderApp(CREATE_PATH);
    await user.type(
      await screen.findByRole('textbox', { name: 'Mutable tag exclusions' }),
      '*a*b*',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Add filter' }));

    // Assert
    expect(
      await screen.findByText('A filter can have at most 2 wildcards (*).'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove filter *a*b*' })).not.toBeInTheDocument();
  });

  it('should list added filters and remove one with its dismiss button', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(baseRoutes());
    renderApp(CREATE_PATH);
    const field = await screen.findByRole('textbox', { name: 'Mutable tag exclusions' });
    await user.type(field, 'release-*{Enter}');
    expect(field).toHaveValue('');

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove filter release-*' }));

    // Assert
    expect(screen.queryByText('release-*')).not.toBeInTheDocument();
  });
});
