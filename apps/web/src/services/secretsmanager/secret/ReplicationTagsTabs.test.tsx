import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { secretsManagerPaths } from '../secretsmanager-paths';
import { createSecretDetail, secretApiUrl, secretArn } from '../secretsmanager-test-data';
import type { SecretReplica } from '../secretsmanager-types';
import { SECRET_NAME, secretPageRoutes } from './secret-page-test-data';

const REPLICAS_URL = secretApiUrl(SECRET_NAME, '/replicas');
const REMOVE_REPLICAS_URL = secretApiUrl(SECRET_NAME, '/replicas/remove');
const TAGS_URL = secretApiUrl(SECRET_NAME, '/tags');

function createReplica(region: string, overrides: Partial<SecretReplica> = {}): SecretReplica {
  return {
    region,
    kmsKeyId: 'alias/aws/secretsmanager',
    status: 'InSync',
    statusMessage: 'Replication succeeded',
    lastAccessedDate: null,
    ...overrides,
  };
}

describe('Secret page Replication tab', () => {
  it('should replicate to a chosen Region and follow the status until it is in sync', async () => {
    // Arrange
    const user = userEvent.setup();
    let replicas: SecretReplica[] = [];
    const fetchMock = mockApi(
      secretPageRoutes(createSecretDetail(SECRET_NAME), {
        [`GET ${secretApiUrl(SECRET_NAME)}`]: () => {
          const secret = createSecretDetail(SECRET_NAME, { replicas });
          // The emulator reports the new replica InProgress once, then InSync
          replicas = replicas.map((replica) => ({
            ...replica,
            status: 'InSync',
            statusMessage: 'Replication succeeded',
          }));
          return { body: { secret } };
        },
        [`POST ${REPLICAS_URL}`]: () => {
          replicas = [createReplica('eu-west-1', { status: 'InProgress', statusMessage: null })];
          return { status: 204 };
        },
      }),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'replication'));
    expect(await screen.findByText(/Playground runs one Region, us-east-1\./)).toBeInTheDocument();
    expect(screen.getByText('Disabled')).toBeVisible();
    await user.click(
      await screen.findByRole('button', { name: 'Replicate secret to other Regions' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Replicate secret' });

    // Act
    await user.click(
      within(dialog).getByRole('button', { name: /AWS Region for replication 1 of 1/ }),
    );
    await user.click(within(dialog).getByRole('option', { name: /Europe \(Ireland\)/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Replicate secret' }));

    // Assert
    expect(
      await screen.findByText(`Secret ${SECRET_NAME} is being replicated to Europe (Ireland).`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', REPLICAS_URL)).toEqual([
      { regions: [{ region: 'eu-west-1' }] },
    ]);
    const row = (await screen.findByText('Europe (Ireland)')).closest('tr');
    if (!row) throw new Error('No replica row');
    expect(await within(row).findByText('In sync')).toBeInTheDocument();
    expect(
      within(row).getByText(secretArn(SECRET_NAME).replace('us-east-1', 'eu-west-1')),
    ).toBeInTheDocument();
    expect(screen.getByText('Enabled')).toBeVisible();
    expect(within(row).getByText('aws/secretsmanager')).toBeInTheDocument();
  });

  it('should replicate only once a Region is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(secretPageRoutes(createSecretDetail(SECRET_NAME)));
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'replication'));
    await user.click(
      await screen.findByRole('button', { name: 'Replicate secret to other Regions' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Replicate secret' });
    const replicate = within(dialog).getByRole('button', { name: 'Replicate secret' });
    expect(replicate).toBeDisabled();
    expect(
      within(dialog).getByRole('button', { name: /Encryption key for replication 1/ }),
    ).toBeDisabled();

    // Act
    await user.click(
      within(dialog).getByRole('button', { name: /AWS Region for replication 1 of 1/ }),
    );
    await user.click(within(dialog).getByRole('option', { name: /Europe \(Ireland\)/ }));

    // Assert
    expect(replicate).toBeEnabled();
  });

  it('should say why a replica failed', async () => {
    // Arrange
    const failed = createReplica('eu-west-1', {
      status: 'Failed',
      statusMessage: 'The key is disabled.',
    });
    mockApi(secretPageRoutes(createSecretDetail(SECRET_NAME, { replicas: [failed] })));

    // Act
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'replication'));

    // Assert
    expect(await screen.findByText('The key is disabled.')).toBeVisible();
  });

  it('should remove the selected replicas after a confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      secretPageRoutes(
        createSecretDetail(SECRET_NAME, {
          replicas: [createReplica('eu-west-1'), createReplica('ap-northeast-1')],
        }),
        { [`POST ${REMOVE_REPLICAS_URL}`]: { status: 204 } },
      ),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'replication'));
    const remove = await screen.findByRole('button', { name: 'Remove replicas' });
    expect(remove).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('checkbox', { name: 'Select Europe (Ireland)' }));
    await user.click(screen.getByRole('button', { name: 'Remove replicas' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remove replicas' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    // Assert
    expect(
      await screen.findByText(`Removed the replicas of secret ${SECRET_NAME} in Europe (Ireland).`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', REMOVE_REPLICAS_URL)).toEqual([
      { regions: ['eu-west-1'] },
    ]);
  });
});

describe('Secret page Tags tab', () => {
  const tags = { env: 'dev', team: 'web', 'aws:cloudformation:stack-name': 'lc-stack' };

  it('should list every tag, the reserved ones included', async () => {
    // Arrange
    mockApi(secretPageRoutes(createSecretDetail(SECRET_NAME, { tags })));

    // Act
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'tags'));

    // Assert
    expect(await screen.findByText('aws:cloudformation:stack-name')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Tags/ })).toHaveTextContent('(3)');
  });

  it('should find a tag by its value', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(secretPageRoutes(createSecretDetail(SECRET_NAME, { tags })));
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'tags'));

    // Act
    await user.type(
      await screen.findByRole('searchbox', { name: 'Find by key or value...' }),
      'web',
    );

    // Assert
    await waitFor(() => expect(screen.queryByText('env')).toBeNull());
    expect(screen.getByText('team')).toBeVisible();
  });

  it('should edit only the user tags and keep the reserved aws: tags out of the request', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      secretPageRoutes(createSecretDetail(SECRET_NAME, { tags }), {
        [`PUT ${TAGS_URL}`]: { status: 204 },
      }),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'tags'));
    await user.click(await screen.findByRole('button', { name: 'Edit tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit tags' });
    expect(within(dialog).queryByDisplayValue('aws:cloudformation:stack-name')).toBeNull();
    expect(within(dialog).getByText(/are reserved for AWS/)).toBeInTheDocument();

    // Act
    await user.click(within(dialog).getAllByRole('button', { name: 'Remove' })[1] as HTMLElement);
    await user.click(within(dialog).getByRole('button', { name: 'Add new tag' }));
    const keys = within(dialog).getAllByPlaceholderText('Enter key');
    await user.type(keys[1] as HTMLElement, 'owner');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(`Tags of secret ${SECRET_NAME} updated.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_URL)).toEqual([
      { tags: { env: 'dev', owner: '' }, loaded: tags },
    ]);
  });

  it('should close without a request when no tag was changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(secretPageRoutes(createSecretDetail(SECRET_NAME, { tags })));
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'tags'));
    await user.click(await screen.findByRole('button', { name: 'Edit tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit tags' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit tags' })).toBeNull());
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_URL)).toEqual([]);
  });

  it('should refuse a new tag key that starts with aws:', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(secretPageRoutes(createSecretDetail(SECRET_NAME)));
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'tags'));
    await user.click(await screen.findByRole('button', { name: 'Edit tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit tags' });
    await user.click(within(dialog).getByRole('button', { name: 'Add new tag' }));

    // Act
    await user.type(within(dialog).getByPlaceholderText('Enter key'), 'aws:owner');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(within(dialog).getByText('Tag keys can\'t start with "aws:".')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_URL)).toEqual([]);
  });
});
