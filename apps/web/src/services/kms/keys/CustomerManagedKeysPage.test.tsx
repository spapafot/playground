import { screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createKey, CUSTOMER_KEY_ID, kmsApiUrls, SECOND_KEY_ID } from '../kms-test-data';

const LIST_PATH = '/kms/keys';

const ordersKey = createKey(CUSTOMER_KEY_ID, { aliases: ['orders'] });
const disabledKey = createKey(SECOND_KEY_ID, { keyState: 'Disabled' });

async function openKeyActions(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Key actions' }));
}

async function selectKey(user: UserEvent, name: string): Promise<void> {
  await user.click(await screen.findByRole('checkbox', { name: `Select ${name}` }));
}

describe('CustomerManagedKeysPage', () => {
  describe('when the emulator has customer managed keys', () => {
    it('should list each key with its alias, status and cryptographic settings', async () => {
      // Arrange
      mockApi({ [kmsApiUrls.customerKeys]: { body: { keys: [ordersKey, disabledKey] } } });

      // Act
      renderApp(LIST_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'orders' })).toHaveAttribute(
        'href',
        `/kms/keys/${CUSTOMER_KEY_ID}`,
      );
      // A key without an alias links through its key ID
      expect(screen.getByRole('link', { name: SECOND_KEY_ID })).toHaveAttribute(
        'href',
        `/kms/keys/${SECOND_KEY_ID}`,
      );
      const ordersRow = within(screen.getByRole('link', { name: 'orders' }).closest('tr')!);
      expect(ordersRow.getByText('Enabled')).toBeInTheDocument();
      expect(ordersRow.getByText('Symmetric')).toBeInTheDocument();
      expect(ordersRow.getByText('SYMMETRIC_DEFAULT')).toBeInTheDocument();
      expect(ordersRow.getByText('Encrypt and decrypt')).toBeInTheDocument();
      expect(screen.getByText('Disabled')).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { level: 1, name: /Customer managed keys/ }),
      ).toHaveTextContent('(2)');
    });

    it('should enable only the key actions the selected key allows', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [kmsApiUrls.customerKeys]: { body: { keys: [ordersKey, disabledKey] } } });
      renderApp(LIST_PATH);
      await selectKey(user, 'orders');

      // Act
      await openKeyActions(user);

      // Assert
      expect(screen.getByRole('menuitem', { name: 'Disable' })).not.toHaveAttribute(
        'aria-disabled',
        'true',
      );
      expect(screen.getByRole('menuitem', { name: 'Enable' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      expect(screen.getByRole('menuitem', { name: 'Cancel key deletion' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });
  });

  describe('when the user disables a key', () => {
    it('should ask for confirmation, then disable it and report success', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [kmsApiUrls.customerKeys]: { body: { keys: [ordersKey] } },
        [`POST ${kmsApiUrls.key(CUSTOMER_KEY_ID, '/disable')}`]: { status: 204 },
      });
      renderApp(LIST_PATH);
      await selectKey(user, 'orders');
      await openKeyActions(user);
      await user.click(screen.getByRole('menuitem', { name: 'Disable' }));
      const dialog = within(await screen.findByRole('dialog'));
      expect(dialog.getByRole('button', { name: 'Disable key' })).toBeDisabled();

      // Act
      await user.click(dialog.getByRole('checkbox', { name: /Confirm that you want to disable/ }));
      await user.click(dialog.getByRole('button', { name: 'Disable key' }));

      // Assert
      expect(await screen.findByText(`Disabled ${CUSTOMER_KEY_ID}.`)).toBeInTheDocument();
      expect(
        fetchMock.mock.calls.some(
          ([input]) => String(input) === kmsApiUrls.key(CUSTOMER_KEY_ID, '/disable'),
        ),
      ).toBe(true);
    });
  });

  describe('when an action on several keys fails part way', () => {
    it('should close the dialog and name the key it stopped at and the keys already changed', async () => {
      // Arrange
      const user = userEvent.setup();
      const secondEnabledKey = createKey(SECOND_KEY_ID, { aliases: ['payments'] });
      mockApi({
        [kmsApiUrls.customerKeys]: { body: { keys: [ordersKey, secondEnabledKey] } },
        [`POST ${kmsApiUrls.key(CUSTOMER_KEY_ID, '/disable')}`]: { status: 204 },
        [`POST ${kmsApiUrls.key(SECOND_KEY_ID, '/disable')}`]: {
          status: 409,
          body: errorBody('KMSInvalidStateException', 'is pending deletion.'),
        },
      });
      renderApp(LIST_PATH);
      await selectKey(user, 'orders');
      await selectKey(user, 'payments');
      await openKeyActions(user);
      await user.click(screen.getByRole('menuitem', { name: 'Disable' }));
      const dialog = within(await screen.findByRole('dialog'));
      await user.click(dialog.getByRole('checkbox', { name: /Confirm that you want to disable/ }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Disable keys' }));

      // Assert
      expect(
        await screen.findByText(
          `Stopped at ${SECOND_KEY_ID}: is pending deletion. Changed before it: ${CUSTOMER_KEY_ID}.`,
        ),
      ).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('when the user schedules a key for deletion', () => {
    it('should refuse a waiting period under 7 days and send the chosen one', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [kmsApiUrls.customerKeys]: { body: { keys: [ordersKey] } },
        [`POST ${kmsApiUrls.key(CUSTOMER_KEY_ID, '/deletion')}`]: {
          body: { deletion: { deletionDate: '2026-11-28T10:00:00.000Z', pendingWindowInDays: 7 } },
        },
      });
      renderApp(LIST_PATH);
      await selectKey(user, 'orders');
      await openKeyActions(user);
      await user.click(screen.getByRole('menuitem', { name: 'Schedule key deletion' }));
      const dialog = within(await screen.findByRole('dialog'));
      const windowInput = dialog.getByRole('textbox', { name: 'Waiting period (in days)' });
      await user.clear(windowInput);
      await user.type(windowInput, '6');
      await user.click(dialog.getByRole('checkbox', { name: /Confirm that you want to schedule/ }));
      expect(dialog.getAllByText('Enter a whole number of days from 7 to 30.')).not.toHaveLength(1);
      expect(dialog.getByRole('button', { name: 'Schedule deletion' })).toBeDisabled();

      // Act
      await user.clear(windowInput);
      await user.type(windowInput, '7');
      await user.click(dialog.getByRole('button', { name: 'Schedule deletion' }));

      // Assert
      expect(await screen.findByText(/is scheduled for deletion on/)).toBeInTheDocument();
      expect(
        getRequestBodies(fetchMock, 'POST', kmsApiUrls.key(CUSTOMER_KEY_ID, '/deletion')),
      ).toEqual([{ pendingWindowInDays: 7 }]);
    });
  });

  describe('when there are no customer managed keys', () => {
    it("should show the console's empty state", async () => {
      // Arrange
      mockApi({ [kmsApiUrls.customerKeys]: { body: { keys: [] } } });

      // Act
      renderApp(LIST_PATH);

      // Assert
      expect(await screen.findByText('Empty Resources')).toBeInTheDocument();
      expect(screen.getByText('No resources to display')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Create key' })).toBeEnabled();
    });
  });

  describe('when the list fails to load', () => {
    it('should show the error with a Retry button', async () => {
      // Arrange
      mockApi({
        [kmsApiUrls.customerKeys]: {
          status: 503,
          body: errorBody('EMULATOR_UNREACHABLE', 'Cannot reach the emulator'),
        },
      });

      // Act
      renderApp(LIST_PATH);

      // Assert
      expect(await screen.findByText(/Cannot reach the emulator/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });
  });
});
