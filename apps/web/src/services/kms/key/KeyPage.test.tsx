import { fireEvent, screen, waitFor, within } from '@testing-library/react';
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
import {
  activeTabPanel,
  AWS_KEY_ID,
  createKeyDetail,
  createRotation,
  CUSTOMER_KEY_ID,
  kmsApiUrls,
  ROOT_ONLY_POLICY,
} from '../kms-test-data';

const CHANGED_ANSWER = {
  status: 409,
  body: errorBody('ChangedSinceOpened', 'It changed since you opened this page.'),
};
const awsKey = createKeyDetail(AWS_KEY_ID, { aliases: ['aws/rds'], keyManager: 'AWS' });
const customerKey = createKeyDetail(CUSTOMER_KEY_ID, {
  aliases: ['orders'],
  description: 'Orders',
});

async function openPolicyEditor(user: ReturnType<typeof userEvent.setup>) {
  // The root-only policy opens in the default view
  await user.click(await screen.findByRole('button', { name: 'Switch to policy view' }));
  await user.click(activeTabPanel().getByRole('button', { name: 'Edit' }));
  return within(await screen.findByRole('dialog'));
}

function customerRoutes(overrides: Parameters<typeof mockApi>[0] = {}) {
  return {
    [kmsApiUrls.key(CUSTOMER_KEY_ID)]: { body: { key: customerKey } },
    [kmsApiUrls.key(CUSTOMER_KEY_ID, '/policy')]: { body: { policy: ROOT_ONLY_POLICY } },
    [kmsApiUrls.key(CUSTOMER_KEY_ID, '/tags')]: { body: { tags: { team: 'payments' } } },
    [kmsApiUrls.key(CUSTOMER_KEY_ID, '/rotation')]: { body: { rotation: createRotation() } },
    [kmsApiUrls.key(CUSTOMER_KEY_ID, '/aliases')]: {
      body: {
        aliases: [
          {
            name: 'orders',
            arn: 'arn:aws:kms:us-east-1:000000000000:alias/orders',
            creationDate: null,
          },
        ],
      },
    },
    ...overrides,
  };
}

describe('KeyPage', () => {
  describe('when the key is AWS managed', () => {
    it('should show the view-only banner, the general configuration and two tabs', async () => {
      // Arrange
      mockApi({
        [kmsApiUrls.key(AWS_KEY_ID)]: { body: { key: awsKey } },
        [kmsApiUrls.key(AWS_KEY_ID, '/policy')]: { body: { policy: ROOT_ONLY_POLICY } },
      });

      // Act
      renderApp(`/kms/defaultKeys/${AWS_KEY_ID}`);

      // Assert
      expect(
        await screen.findByText(/This AWS managed key is created, managed and used on your behalf/),
      ).toBeInTheDocument();
      expect(screen.getByText('aws/rds')).toBeInTheDocument();
      expect(screen.getByText('No record since key creation')).toBeInTheDocument();
      expect(screen.getByText('Single Region')).toBeInTheDocument();
      expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
        'Key policy',
        'Cryptographic configuration',
      ]);
      expect(await screen.findByLabelText('Key policy')).toHaveTextContent(
        '"Sid": "Enable IAM User Permissions"',
      );
      expect(screen.queryByRole('button', { name: 'Key actions' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    });

    it('should show the cryptographic configuration with the captured labels', async () => {
      // Arrange
      mockApi({ [kmsApiUrls.key(AWS_KEY_ID)]: { body: { key: awsKey } } });

      // Act
      renderApp(`/kms/defaultKeys/${AWS_KEY_ID}?tab=cryptographicConfiguration`);

      // Assert
      expect(await screen.findByText('Key Type')).toBeInTheDocument();
      expect(screen.getByText('AWS KMS')).toBeInTheDocument();
      expect(screen.getByText('Key Usage')).toBeInTheDocument();
      expect(screen.getByText('Encrypt and decrypt')).toBeInTheDocument();
    });
  });

  describe('when the key is customer managed', () => {
    it('should show Key actions and the six tabs of a symmetric encryption key', async () => {
      // Arrange
      mockApi(customerRoutes());

      // Act
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);

      // Assert
      expect(await screen.findByRole('button', { name: 'Key actions' })).toBeInTheDocument();
      expect(screen.getByText('Orders')).toBeInTheDocument();
      expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
        'Key policy',
        'Cryptographic configuration',
        'Tags',
        'Key rotation',
        'Aliases',
        'Grants',
      ]);
    });

    it('should save an edited key policy', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        customerRoutes({
          [`PUT ${kmsApiUrls.key(CUSTOMER_KEY_ID, '/policy')}`]: { status: 204 },
        }),
      );
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);
      const dialog = await openPolicyEditor(user);
      const policy = '{"Version":"2012-10-17","Statement":[]}';

      // Act
      fireEvent.change(dialog.getByLabelText('Key policy'), { target: { value: policy } });
      await user.click(dialog.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await screen.findByText(`Updated the key policy of ${CUSTOMER_KEY_ID}.`),
      ).toBeVisible();
      expect(
        getRequestBodies(fetchMock, 'PUT', kmsApiUrls.key(CUSTOMER_KEY_ID, '/policy')),
      ).toEqual([{ policy, loaded: ROOT_ONLY_POLICY }]);
    });

    it('should delete the selected alias after confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const deleteUrl = '/api/kms/aliases/orders';
      const alias = {
        name: 'orders',
        arn: 'arn:aws:kms:us-east-1:000000000000:alias/orders',
        creationDate: null,
      };
      let isDeleted = false;
      const fetchMock = mockApi(
        customerRoutes({
          // The aliases drop the row while the key is still being read again
          [kmsApiUrls.key(CUSTOMER_KEY_ID)]: lateRoute({ body: { key: customerKey } }),
          [kmsApiUrls.key(CUSTOMER_KEY_ID, '/aliases')]: () => ({
            body: { aliases: isDeleted ? [] : [alias] },
          }),
          [`DELETE ${deleteUrl}`]: () => {
            isDeleted = true;
            return { status: 204 };
          },
        }),
      );
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);
      await user.click(await screen.findByRole('tab', { name: 'Aliases' }));
      await user.click(await screen.findByRole('radio', { name: 'Select orders' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete alias orders?' });
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Deleted the alias orders.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', deleteUrl)).toHaveLength(1);
      expect(await screen.findByText('No aliases')).toBeVisible();
    });

    it('should keep the lockout refusal inside the policy dialog', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(
        customerRoutes({
          [`PUT ${kmsApiUrls.key(CUSTOMER_KEY_ID, '/policy')}`]: {
            status: 400,
            body: errorBody(
              'MalformedPolicyDocumentException',
              'The new key policy will not allow you to update the key policy in the future.',
            ),
          },
        }),
      );
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);
      const dialog = await openPolicyEditor(user);

      // Act
      fireEvent.change(dialog.getByLabelText('Key policy'), { target: { value: '{}' } });
      await user.click(dialog.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await dialog.findByText(/will not allow you to update the key policy in the future/),
      ).toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('should turn on automatic rotation with the chosen period', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        customerRoutes({
          [`PUT ${kmsApiUrls.key(CUSTOMER_KEY_ID, '/rotation')}`]: { status: 204 },
        }),
      );
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=keyRotation`);
      await screen.findByText('Automatic key rotation');
      await user.click(activeTabPanel().getByRole('button', { name: 'Edit' }));
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      await user.click(dialog.getByRole('checkbox', { name: 'Automatically rotate this KMS key' }));
      const period = dialog.getByRole('textbox', { name: 'Rotation period (in days)' });
      await user.clear(period);
      await user.type(period, '180');
      await user.click(dialog.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await screen.findByText(`Updated the automatic key rotation of ${CUSTOMER_KEY_ID}.`),
      ).toBeVisible();
      expect(
        getRequestBodies(fetchMock, 'PUT', kmsApiUrls.key(CUSTOMER_KEY_ID, '/rotation')),
      ).toEqual([
        { enabled: true, periodInDays: 180, loaded: { enabled: false, periodInDays: null } },
      ]);
    });

    it('should send nothing when the policy dialog is saved without a change', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(customerRoutes());
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);
      const dialog = await openPolicyEditor(user);

      // Act
      await user.click(dialog.getByRole('button', { name: 'Save changes' }));

      // Assert
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(
        getRequestBodies(fetchMock, 'PUT', kmsApiUrls.key(CUSTOMER_KEY_ID, '/policy')),
      ).toEqual([]);
    });

    it('should keep the typed policy when it changed elsewhere, and save it the second time', async () => {
      // Arrange
      const user = userEvent.setup();
      const url = kmsApiUrls.key(CUSTOMER_KEY_ID, '/policy');
      const policyElsewhere = '{"Version":"2012-10-17","Id":"elsewhere","Statement":[]}';
      const typedPolicy = '{"Version":"2012-10-17","Id":"typed","Statement":[]}';
      let stored = ROOT_ONLY_POLICY;
      const fetchMock = mockApi(
        customerRoutes({
          [url]: () => ({ body: { policy: stored } }),
          [`PUT ${url}`]: ({ body }) =>
            (body as { loaded: string }).loaded === stored ? { status: 204 } : CHANGED_ANSWER,
        }),
      );
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);
      const dialog = await openPolicyEditor(user);
      fireEvent.change(dialog.getByLabelText('Key policy'), { target: { value: typedPolicy } });
      stored = policyElsewhere;

      // Act
      await user.click(dialog.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await dialog.findByText('The key policy changed since you opened this page'),
      ).toBeInTheDocument();
      expect(dialog.getByLabelText('Key policy')).toHaveValue(typedPolicy);
      await user.click(dialog.getByRole('button', { name: 'Save changes' }));
      expect(
        await screen.findByText(`Updated the key policy of ${CUSTOMER_KEY_ID}.`),
      ).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', url)[1]).toEqual({
        policy: typedPolicy,
        loaded: policyElsewhere,
      });
    });

    it('should keep the typed rotation when it changed elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const url = kmsApiUrls.key(CUSTOMER_KEY_ID, '/rotation');
      let rotation = createRotation({ enabled: true, periodInDays: 365 });
      const fetchMock = mockApi(
        customerRoutes({
          [url]: () => ({ body: { rotation } }),
          [`PUT ${url}`]: ({ body }) =>
            (body as { loaded: { enabled: boolean } }).loaded.enabled === rotation.enabled
              ? { status: 204 }
              : CHANGED_ANSWER,
        }),
      );
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=keyRotation`);
      await screen.findByText('Automatic key rotation');
      await user.click(activeTabPanel().getByRole('button', { name: 'Edit' }));
      const dialog = within(await screen.findByRole('dialog'));
      const period = dialog.getByRole('textbox', { name: 'Rotation period (in days)' });
      await user.clear(period);
      await user.type(period, '180');
      rotation = createRotation({ enabled: false });

      // Act
      await user.click(dialog.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await dialog.findByText(/It is now off/)).toBeInTheDocument();
      expect(period).toHaveValue('180');
      await user.click(dialog.getByRole('button', { name: 'Save changes' }));
      expect(
        await screen.findByText(`Updated the automatic key rotation of ${CUSTOMER_KEY_ID}.`),
      ).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', url)[1]).toEqual({
        enabled: true,
        periodInDays: 180,
        loaded: { enabled: false, periodInDays: null },
      });
    });

    it('should save tags with those it was opened with, and only show the tags of AWS', async () => {
      // Arrange
      const user = userEvent.setup();
      const url = kmsApiUrls.key(CUSTOMER_KEY_ID, '/tags');
      const loaded = { team: 'payments', 'aws:cloudformation:stack-name': 'shop' };
      const fetchMock = mockApi(
        customerRoutes({
          [url]: { body: { tags: loaded } },
          [`PUT ${url}`]: { status: 204 },
        }),
      );
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=tags`);
      await screen.findByRole('tab', { name: 'Tags' });
      await user.click(await activeTabPanel().findByRole('button', { name: 'Edit' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Edit tags' }));
      expect(dialog.getByText('Tags of AWS services')).toBeInTheDocument();

      // Act
      await user.type(dialog.getByRole('textbox', { name: /^Value/ }), '-eu');
      await user.click(dialog.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText(`Updated the tags of ${CUSTOMER_KEY_ID}.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
        { tags: { team: 'payments-eu' }, loaded },
      ]);
    });

    it('should show why the tags were not saved inside the dialog', async () => {
      // Arrange
      const user = userEvent.setup();
      const message = 'The key is pending deletion.';
      mockApi(
        customerRoutes({
          [`PUT ${kmsApiUrls.key(CUSTOMER_KEY_ID, '/tags')}`]: {
            status: 409,
            body: errorBody('KMSInvalidStateException', message),
          },
        }),
      );
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=tags`);
      await screen.findByRole('tab', { name: 'Tags' });
      await user.click(await activeTabPanel().findByRole('button', { name: 'Edit' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Edit tags' }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Remove' }));
      await user.click(dialog.getByRole('button', { name: 'Save changes' }));

      // Assert
      await expectErrorInDialog('Edit tags', { header: 'Failed to update tags', message });
    });

    it('should show a rotation in progress and keep Rotate now disabled meanwhile', async () => {
      // Arrange
      mockApi(
        customerRoutes({
          [kmsApiUrls.key(CUSTOMER_KEY_ID, '/rotation')]: {
            body: {
              rotation: createRotation({ onDemandRotationStartDate: '2026-11-21T10:00:00Z' }),
            },
          },
        }),
      );

      // Act
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=keyRotation`);

      // Assert
      expect(await screen.findByText(/On-demand rotation in progress/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Rotate now' })).toBeDisabled();
    });

    it('should create an alias and refuse an alias that is already taken', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(
        customerRoutes({
          [`POST ${kmsApiUrls.key(CUSTOMER_KEY_ID, '/aliases')}`]: {
            status: 409,
            body: errorBody('AlreadyExistsException', 'already exists'),
          },
        }),
      );
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=aliases`);
      await user.click(await screen.findByRole('button', { name: 'Create alias' }));
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      await user.type(dialog.getByRole('textbox', { name: 'Alias' }), 'orders');
      await user.click(dialog.getByRole('button', { name: 'Create alias' }));

      // Assert
      expect(
        await dialog.findByText('This alias is already in use. Choose another alias.'),
      ).toBeInTheDocument();
    });

    it('should disable every change while the key is pending deletion', async () => {
      // Arrange
      mockApi(
        customerRoutes({
          [kmsApiUrls.key(CUSTOMER_KEY_ID)]: {
            body: {
              key: {
                ...customerKey,
                keyState: 'PendingDeletion',
                deletionDate: '2026-11-28T10:00:00Z',
              },
            },
          },
        }),
      );

      // Act
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=tags`);

      // Assert
      expect(await screen.findByText('Pending deletion')).toBeInTheDocument();
      expect(screen.getByText('Scheduled deletion date')).toBeInTheDocument();
      expect(await activeTabPanel().findByRole('button', { name: 'Edit' })).toBeDisabled();
    });
  });

  describe('when the key is disabled', () => {
    it('should disable the rotation changes, which KMS refuses on a disabled key', async () => {
      // Arrange
      mockApi(
        customerRoutes({
          [kmsApiUrls.key(CUSTOMER_KEY_ID)]: {
            body: { key: { ...customerKey, keyState: 'Disabled' } },
          },
        }),
      );

      // Act
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=keyRotation`);

      // Assert
      expect(await screen.findByText(/Enable the key to change its rotation/)).toBeInTheDocument();
      expect(activeTabPanel().getByRole('button', { name: 'Edit' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Rotate now' })).toBeDisabled();
    });
  });

  describe('when KMS refuses a rotation change', () => {
    it('should show the refusal inside the dialog', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(
        customerRoutes({
          [`POST ${kmsApiUrls.key(CUSTOMER_KEY_ID, '/rotations')}`]: {
            status: 400,
            body: errorBody('DisabledException', 'The key is disabled.'),
          },
        }),
      );
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=keyRotation`);
      await user.click(await screen.findByRole('button', { name: 'Rotate now' }));
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Rotate now' }));

      // Assert
      expect(await dialog.findByText('The key is disabled.')).toBeInTheDocument();
      expect(dialog.getByText('Failed to rotate key material')).toBeInTheDocument();
    });
  });

  describe('when a key is opened under the other manager or with a tab it lacks', () => {
    it("should move to the key's own list, so the breadcrumbs and title match", async () => {
      // Arrange
      mockApi({
        [kmsApiUrls.key(AWS_KEY_ID)]: { body: { key: awsKey } },
        [kmsApiUrls.key(AWS_KEY_ID, '/policy')]: { body: { policy: ROOT_ONLY_POLICY } },
      });

      // Act
      renderApp(`/kms/keys/${AWS_KEY_ID}?tab=tags`);

      // Assert
      expect(await screen.findByRole('link', { name: 'AWS managed keys' })).toBeInTheDocument();
      await waitFor(() => expect(document.title).toContain(`${AWS_KEY_ID} - Key policy`));
      expect(screen.getByRole('tab', { name: 'Key policy' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
    });
  });

  describe('when the key is pending deletion', () => {
    it('should keep the key policy and description Edit visible but disabled', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(
        customerRoutes({
          [kmsApiUrls.key(CUSTOMER_KEY_ID)]: {
            body: { key: { ...customerKey, keyState: 'PendingDeletion' } },
          },
        }),
      );

      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Switch to policy view' }));

      // Assert
      expect(activeTabPanel().getByRole('button', { name: 'Edit' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Edit description' })).toBeDisabled();
    });
  });

  describe('when the key does not exist', () => {
    it('should show the not-found state with a way back to the list', async () => {
      // Arrange
      mockApi({
        [kmsApiUrls.key('missing')]: {
          status: 404,
          body: errorBody('NotFoundException', "Invalid keyId 'missing'"),
        },
      });

      // Act
      renderApp('/kms/keys/missing');

      // Assert
      expect(await screen.findByText('Key not found')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Go to Customer managed keys' })).toHaveAttribute(
        'href',
        '/kms/keys',
      );
    });
  });
});
