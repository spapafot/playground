import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import {
  createRdsManagedSecret,
  createSecretSummary,
  ENCRYPTION_KEYS_URL,
  encryptionKeys,
  SECRETS_LIST_URL,
  SECRETS_LIST_WITH_DELETED_URL,
} from '../secretsmanager-test-data';

const LIST_PATH = '/secretsmanager/listsecrets';

const ordersSecret = createSecretSummary('prod/orders', {
  description: 'Orders database',
  lastAccessedDate: '2026-11-20T00:00:00.000Z',
  createdDate: '2026-11-19T08:47:08.427Z',
  tags: { team: 'payments' },
});
const apiKeySecret = createSecretSummary('lc-api-key');
const deletedSecret = createSecretSummary('old/token', {
  deletedDate: '2026-11-21T09:30:00.000Z',
});

function getRowOf(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr');
  if (!row) throw new Error(`No table row for ${name}`);
  return row;
}

describe('SecretsListPage', () => {
  describe('when the emulator has no secrets', () => {
    it('should show "No secrets" with the button that opens the wizard', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [SECRETS_LIST_URL]: { body: { secrets: [] } } });
      renderApp(LIST_PATH);
      expect(await screen.findByText('No secrets')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Store a new secret' }));

      // Assert
      expect(await screen.findByRole('radio', { name: /Other type of secret/ })).toBeVisible();
    });
  });

  describe('when the emulator has secrets', () => {
    it('should list each secret with its description and UTC dates', async () => {
      // Arrange
      mockApi({ [SECRETS_LIST_URL]: { body: { secrets: [ordersSecret, apiKeySecret] } } });

      // Act
      renderApp(LIST_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'prod/orders' })).toHaveAttribute(
        'href',
        '/secretsmanager/secret/prod%2Forders',
      );
      const ordersRow = within(getRowOf('prod/orders'));
      expect(ordersRow.getByText('Orders database')).toBeInTheDocument();
      expect(ordersRow.getByText('November 20, 2026')).toBeInTheDocument();
      expect(ordersRow.getByText('November 19, 2026 at 08:47:08')).toBeInTheDocument();
      const apiKeyRow = within(getRowOf('lc-api-key'));
      expect(apiKeyRow.getAllByText('-')).toHaveLength(2);
      expect(screen.getByRole('heading', { level: 1, name: /Secrets/ })).toHaveTextContent('(2)');
      expect(screen.getByText(/^Last updated /)).toBeInTheDocument();
    });

    it('should keep only the secrets whose tag value matches the filter', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [SECRETS_LIST_URL]: { body: { secrets: [ordersSecret, apiKeySecret] } } });
      renderApp(LIST_PATH);
      await screen.findByRole('link', { name: 'prod/orders' });

      // Act
      await user.type(
        screen.getByPlaceholderText(
          'Filter secrets by name, description, tag key, tag value, owning service or primary Region',
        ),
        'PAYMENTS',
      );

      // Assert
      expect(screen.getByRole('link', { name: 'prod/orders' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'lc-api-key' })).not.toBeInTheDocument();
    });

    it('should list a secret managed by RDS like the others', async () => {
      // Arrange
      const rdsSecret = createRdsManagedSecret();
      mockApi({ [SECRETS_LIST_URL]: { body: { secrets: [rdsSecret] } } });

      // Act
      renderApp(LIST_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: rdsSecret.name })).toHaveAttribute(
        'href',
        `/secretsmanager/secret/${encodeURIComponent(rdsSecret.name)}`,
      );
    });

    it('should open the wizard from the Create dropdown', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [SECRETS_LIST_URL]: { body: { secrets: [apiKeySecret] } },
        [ENCRYPTION_KEYS_URL]: { body: { keys: encryptionKeys } },
      });
      renderApp(LIST_PATH);
      await screen.findByRole('link', { name: 'lc-api-key' });

      // Act
      await user.click(
        screen.getByRole('button', { name: 'Create a secret or a cross-account replica' }),
      );
      await user.click(await screen.findByRole('menuitem', { name: 'Store a new secret' }));

      // Assert
      expect(await screen.findByRole('radio', { name: /Other type of secret/ })).toBeVisible();
    });
  });

  describe('when sorting by a date column', () => {
    it('should sort ascending, then descending on the second click', async () => {
      // Arrange
      const user = userEvent.setup();
      const older = createSecretSummary('b-older', { createdDate: '2026-11-01T08:00:00.000Z' });
      const newer = createSecretSummary('a-newer', { createdDate: '2026-11-21T08:00:00.000Z' });
      mockApi({ [SECRETS_LIST_URL]: { body: { secrets: [newer, older] } } });
      renderApp(LIST_PATH);
      await screen.findByRole('link', { name: 'a-newer' });
      const names = () =>
        screen
          .getAllByRole('link')
          .map((link) => link.textContent)
          .filter((text) => text === 'a-newer' || text === 'b-older');

      // Act
      await user.click(screen.getAllByText('Created on (UTC)')[0]!);
      const ascending = names();
      await user.click(screen.getAllByText('Created on (UTC)')[0]!);

      // Assert
      expect(ascending).toEqual(['b-older', 'a-newer']);
      expect(names()).toEqual(['a-newer', 'b-older']);
    });
  });

  describe('when the secrets scheduled for deletion are shown', () => {
    it('should request them and mark them with their deletion date', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [SECRETS_LIST_URL]: { body: { secrets: [apiKeySecret] } },
        [SECRETS_LIST_WITH_DELETED_URL]: { body: { secrets: [apiKeySecret, deletedSecret] } },
      });
      renderApp(LIST_PATH);
      await screen.findByRole('link', { name: 'lc-api-key' });
      expect(screen.queryByRole('columnheader', { name: /Deleted on/ })).not.toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Preferences' }));
      const dialog = await screen.findByRole('dialog', { name: 'Preferences' });
      await user.click(
        within(dialog).getByRole('checkbox', { name: 'Show secrets scheduled for deletion' }),
      );
      await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

      // Assert
      const deletedRow = within(
        await screen
          .findByRole('link', { name: 'old/token' })
          .then((link) => link.closest('tr') as HTMLElement),
      );
      expect(deletedRow.getByText('Scheduled for deletion')).toBeInTheDocument();
      expect(deletedRow.getByText('November 21, 2026 at 09:30:00')).toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: /Deleted on \(UTC\)/ })).toBeInTheDocument();
      const requestedUrls = fetchMock.mock.calls.map(([input]) => String(input));
      expect(requestedUrls).toContain(SECRETS_LIST_WITH_DELETED_URL);
    });
  });
});
