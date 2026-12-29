import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { secretsManagerPaths } from '../secretsmanager-paths';
import {
  createRdsManagedSecret,
  createSecretDetail,
  CUSTOMER_KEY_ARN,
  secretApiUrl,
} from '../secretsmanager-test-data';
import { SECRET_NAME, createSecretValue, secretPageRoutes } from './secret-page-test-data';

const MARKED_SECRET = createSecretDetail(SECRET_NAME, {
  deletedDate: '2026-11-21T09:10:37.861Z',
});

function valueOf(label: string): string | null | undefined {
  return screen.getByText(label).closest('dt')?.nextElementSibling?.textContent;
}

async function openActions(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Secret details actions' }));
}

describe('SecretPage', () => {
  it('should show a not found state for a secret that does not exist', async () => {
    // Arrange
    mockApi({
      [secretApiUrl(SECRET_NAME)]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', "Secrets Manager can't find the secret."),
      },
    });

    // Act
    renderApp(secretsManagerPaths.secret(SECRET_NAME));

    // Assert
    expect(await screen.findByText('Secret not found')).toBeInTheDocument();
    expect(
      screen.getByText(`The secret ${SECRET_NAME} does not exist in this Region.`, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Secrets' })).toHaveAttribute(
      'href',
      secretsManagerPaths.secrets,
    );
  });

  it('should go on to the name of a secret that a link names by its ARN', async () => {
    // Arrange
    const secret = createSecretDetail(SECRET_NAME);
    mockApi({ ...secretPageRoutes(secret), [secretApiUrl(secret.arn)]: { body: { secret } } });

    // Act
    renderApp(secretsManagerPaths.secret(secret.arn, 'tags'));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: SECRET_NAME })).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Tags' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('should show the secret details on the Overview tab', async () => {
    // Arrange
    const secret = createSecretDetail(SECRET_NAME, { kmsKeyId: CUSTOMER_KEY_ARN });
    mockApi(secretPageRoutes(secret));

    // Act
    renderApp(secretsManagerPaths.secret(SECRET_NAME));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: SECRET_NAME })).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Overview' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(await screen.findByText('lc-app')).toBeInTheDocument();
    expect(screen.getByText(secret.arn)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy Secret ARN' })).toBeInTheDocument();
    expect(valueOf('Secret description')).toBe('-');
    expect(valueOf('Secret type')).toBe('-');
    expect(screen.queryByText('Primary Region')).not.toBeInTheDocument();
    expect(screen.queryByText('Owning service')).not.toBeInTheDocument();
    expect(document.title).toBe(`${SECRET_NAME} | Secrets Manager | us-east-1`);
  });

  it('should show the type and the primary Region of a secret that has them', async () => {
    // Arrange
    mockApi(
      secretPageRoutes(
        createSecretDetail(SECRET_NAME, { type: 'partner-type', primaryRegion: 'us-east-1' }),
      ),
    );

    // Act
    renderApp(secretsManagerPaths.secret(SECRET_NAME));

    // Assert
    expect(await screen.findByText('partner-type')).toBeInTheDocument();
    expect(valueOf('Primary Region')).toBe('us-east-1');
  });

  it('should read the secret again from every tab', async () => {
    // Arrange
    const user = userEvent.setup();
    let description = 'Before';
    mockApi(
      secretPageRoutes(createSecretDetail(SECRET_NAME), {
        [secretApiUrl(SECRET_NAME)]: () => ({
          body: { secret: createSecretDetail(SECRET_NAME, { description }) },
        }),
      }),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
    expect(await screen.findByText('Before')).toBeInTheDocument();
    description = 'After';

    // Act
    await user.click(screen.getByRole('button', { name: 'Refresh secret details' }));

    // Assert
    expect(await screen.findByText('After')).toBeInTheDocument();
  });

  it('should open the tab named in the URL and keep the chosen tab in the URL', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(secretPageRoutes(createSecretDetail(SECRET_NAME)));
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'versions'));
    expect(await screen.findByRole('tab', { name: 'Versions' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    // Act
    await user.click(screen.getByRole('tab', { name: 'Tags' }));

    // Assert
    expect(screen.getByRole('tab', { name: 'Tags' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('button', { name: 'Edit tags' })).toBeInTheDocument();
  });

  describe('when the secret is managed by another service', () => {
    const managed = createRdsManagedSecret();

    it('should explain who manages it and disable what that service owns', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(secretPageRoutes(managed));
      renderApp(secretsManagerPaths.secret(managed.name));

      // Act
      await openActions(user);

      // Assert
      expect(
        screen.getByText(/This secret is managed by Amazon RDS\. You can view it/),
      ).toBeInTheDocument();
      expect(valueOf('Owning service')).toBe('Amazon RDS');
      for (const action of ['Edit description', 'Edit encryption key', 'Delete secret']) {
        expect(screen.getByRole('menuitem', { name: new RegExp(action) })).toHaveAttribute(
          'aria-disabled',
          'true',
        );
      }
      expect(screen.getByRole('button', { name: 'Retrieve secret value' })).toBeEnabled();
      expect(await screen.findByRole('button', { name: 'Edit permissions' })).toBeEnabled();
    });

    it('should keep retrieving enabled but disable editing the value', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(
        secretPageRoutes(managed, {
          [secretApiUrl(managed.name, '/value')]: { body: { value: createSecretValue() } },
        }),
      );
      renderApp(secretsManagerPaths.secret(managed.name));

      // Act
      await user.click(await screen.findByRole('button', { name: 'Retrieve secret value' }));

      // Assert
      expect(await screen.findByText('admin')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Edit' })).toHaveAttribute('aria-disabled', 'true');
    });

    it('should allow rotating immediately, replicas and tags but not editing rotation', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(secretPageRoutes(managed));
      renderApp(secretsManagerPaths.secret(managed.name, 'rotation'));

      // Act
      const editRotation = await screen.findByRole('button', { name: 'Edit rotation' });

      // Assert
      expect(editRotation).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('button', { name: 'Rotate secret immediately' })).toBeEnabled();
      expect(screen.getByText('Every 7 days')).toBeInTheDocument();
      await user.click(screen.getByRole('tab', { name: 'Replication' }));
      expect(
        await screen.findByRole('button', { name: 'Replicate secret to other Regions' }),
      ).toBeEnabled();
      await user.click(screen.getByRole('tab', { name: 'Tags' }));
      expect(await screen.findByRole('button', { name: 'Edit tags' })).toBeEnabled();
      expect(screen.getByText('aws:rds:primaryDBInstanceArn')).toBeInTheDocument();
    });
  });

  describe('when the secret is scheduled for deletion', () => {
    it('should cancel the deletion from the details', async () => {
      // Arrange
      const user = userEvent.setup();
      const restoreUrl = secretApiUrl(SECRET_NAME, '/restore');
      const fetchMock = mockApi(
        secretPageRoutes(MARKED_SECRET, { [`POST ${restoreUrl}`]: { status: 204 } }),
      );
      renderApp(secretsManagerPaths.secret(SECRET_NAME));
      await screen.findByText('This secret has been scheduled for deletion.');

      // Act
      await user.click(screen.getByRole('button', { name: 'Cancel deletion' }));

      // Assert
      expect(
        await screen.findByText(`Deletion of secret ${SECRET_NAME} canceled.`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', restoreUrl)).toHaveLength(1);
    });

    it('should show only the details, and not read the resource policy', async () => {
      // Arrange
      const fetchMock = mockApi(secretPageRoutes(MARKED_SECRET));

      // Act
      renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));

      // Assert
      expect(await screen.findByRole('button', { name: 'Cancel deletion' })).toBeEnabled();
      expect(valueOf('Deleted on')).toBe('11/21/2026');
      expect(screen.queryByRole('button', { name: 'Secret details actions' })).toBeNull();
      expect(screen.queryByRole('tab')).toBeNull();
      expect(getRequestBodies(fetchMock, 'GET', secretApiUrl(SECRET_NAME, '/policy'))).toEqual([]);
    });
  });
});
