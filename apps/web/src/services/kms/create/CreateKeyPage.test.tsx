import { fireEvent, screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { doubleClickNext } from '../../../test/double-click';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createKey,
  createKeyDetail,
  createRotation,
  CUSTOMER_KEY_ID,
  iamRoles,
  iamUsers,
  kmsApiUrls,
  ROOT_ONLY_POLICY,
} from '../kms-test-data';

const CREATE_PATH = '/kms/keys/create';
const created = createKey(CUSTOMER_KEY_ID, { aliases: ['orders'] });

function mockWizardApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    '/api/iam/users': { body: { users: iamUsers } },
    '/api/iam/roles': { body: { roles: iamRoles } },
    [kmsApiUrls.key(CUSTOMER_KEY_ID)]: { body: { key: createKeyDetail(CUSTOMER_KEY_ID) } },
    [kmsApiUrls.key(CUSTOMER_KEY_ID, '/policy')]: { body: { policy: ROOT_ONLY_POLICY } },
    [kmsApiUrls.key(CUSTOMER_KEY_ID, '/rotation')]: { body: { rotation: createRotation() } },
    ...extraRoutes,
  });
}

async function clickNext(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Next' }));
}

interface CreateKeyBody {
  alias: string;
  description: string;
  tags: Record<string, string>;
  policy: string;
  keySpec: string;
  keyUsage: string;
  origin: string;
}

async function finishWithAlias(user: UserEvent): Promise<void> {
  await clickNext(user);
  await user.type(await screen.findByRole('textbox', { name: 'Alias' }), 'orders');
  await user.click(screen.getByRole('button', { name: 'Skip to Review' }));
  await user.click(await screen.findByRole('button', { name: 'Finish' }));
}

describe('CreateKeyPage', () => {
  describe('when the user creates a key with only an alias', () => {
    it("should send the alias and the console's default policy, then open the key", async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [`POST ${kmsApiUrls.keys}`]: { status: 201, body: { key: created } },
      });
      renderApp(CREATE_PATH);
      expect(await screen.findByText('Symmetric')).toBeInTheDocument();
      await clickNext(user);
      await user.type(await screen.findByRole('textbox', { name: 'Alias' }), 'orders');
      await user.click(screen.getByRole('button', { name: 'Skip to Review' }));

      // Act
      await user.click(await screen.findByRole('button', { name: 'Finish' }));

      // Assert
      expect(
        await screen.findByText(
          `Your AWS KMS key was created with alias orders and key ID ${CUSTOMER_KEY_ID}.`,
        ),
      ).toBeInTheDocument();
      const [body] = getRequestBodies(fetchMock, 'POST', kmsApiUrls.keys) as CreateKeyBody[];
      expect(body).toMatchObject({ alias: 'orders', description: '', tags: {} });
      expect(JSON.parse(body?.policy ?? '')).toEqual({
        Id: 'key-consolepolicy-3',
        Version: '2012-10-17',
        Statement: [
          {
            Sid: 'Enable IAM User Permissions',
            Effect: 'Allow',
            Principal: { AWS: 'arn:aws:iam::000000000000:root' },
            Action: 'kms:*',
            Resource: '*',
          },
        ],
      });
      expect(
        await screen.findByRole('heading', { level: 1, name: new RegExp(CUSTOMER_KEY_ID) }),
      ).toBeVisible();
    });
  });

  describe('when "Next" is double clicked before the review', () => {
    it('should create nothing', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [`POST ${kmsApiUrls.keys}`]: { status: 201, body: { key: created } },
      });
      renderApp(CREATE_PATH);
      await screen.findByText('Symmetric');
      await clickNext(user);
      await user.type(await screen.findByRole('textbox', { name: 'Alias' }), 'orders');
      await user.click(screen.getByRole('button', { name: 'Skip to Review' }));
      await user.click(await screen.findByRole('button', { name: 'Previous' }));

      // Act
      await doubleClickNext('Finish');

      // Assert
      expect(await screen.findByRole('button', { name: 'Finish' })).toBeEnabled();
      expect(getRequestBodies(fetchMock, 'POST', kmsApiUrls.keys)).toEqual([]);
    });
  });

  describe('when the user names administrators and users', () => {
    it('should add their statements to the key policy', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [`POST ${kmsApiUrls.keys}`]: { status: 201, body: { key: created } },
      });
      renderApp(CREATE_PATH);
      await screen.findByText('Symmetric');
      await clickNext(user);
      await user.type(await screen.findByRole('textbox', { name: 'Alias' }), 'orders');
      await clickNext(user);
      await user.click(await screen.findByRole('checkbox', { name: 'admin is not selected' }));
      await user.click(
        screen.getByRole('checkbox', { name: 'Allow key administrators to delete this key.' }),
      );
      await clickNext(user);
      await user.click(await screen.findByRole('checkbox', { name: 'app is not selected' }));
      await clickNext(user);
      expect(await screen.findByLabelText('Key policy')).toHaveTextContent(
        'Allow administration of the key',
      );
      await clickNext(user);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Finish' }));

      // Assert
      await screen.findByText(/Your AWS KMS key was created/);
      const [body] = getRequestBodies(fetchMock, 'POST', kmsApiUrls.keys) as CreateKeyBody[];
      const statements = (
        JSON.parse(body?.policy ?? '') as {
          Statement: { Sid: string; Principal: unknown; Action: string[] }[];
        }
      ).Statement;
      expect(statements.map((statement) => statement.Sid)).toEqual([
        'Enable IAM User Permissions',
        'Allow administration of the key',
        'Allow use of the key',
        'Allow attachment of persistent resources',
      ]);
      expect(statements[1]?.Principal).toEqual({ AWS: 'arn:aws:iam::000000000000:role/admin' });
      expect(statements[1]?.Action).not.toContain('kms:ScheduleKeyDeletion');
      expect(statements[2]?.Principal).toEqual({ AWS: 'arn:aws:iam::000000000000:user/app' });
    });
  });

  describe('when the alias is missing or taken', () => {
    it('should keep the user on step 2 until an alias is entered', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi();
      renderApp(CREATE_PATH);
      await screen.findByText('Symmetric');
      await clickNext(user);

      // Act
      await clickNext(user);

      // Assert
      expect(await screen.findByText('Enter an alias.')).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Alias' })).toBeInTheDocument();
    });

    it('should show a taken alias under the field on step 2', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi({
        [`POST ${kmsApiUrls.keys}`]: {
          status: 409,
          body: errorBody(
            'AlreadyExistsException',
            'An alias with the name orders already exists.',
          ),
        },
      });
      renderApp(CREATE_PATH);
      await screen.findByText('Symmetric');
      await clickNext(user);
      await user.type(await screen.findByRole('textbox', { name: 'Alias' }), 'orders');
      await user.click(screen.getByRole('button', { name: 'Skip to Review' }));

      // Act
      await user.click(await screen.findByRole('button', { name: 'Finish' }));

      // Assert
      expect(
        await screen.findByText('This alias is already in use. Choose another alias.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Alias' })).toHaveValue('orders');
    });

    it('should refuse the reserved aws/ prefix', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi();
      renderApp(CREATE_PATH);
      await screen.findByText('Symmetric');
      await clickNext(user);
      await user.type(await screen.findByRole('textbox', { name: 'Alias' }), 'aws/orders');

      // Act
      await clickNext(user);

      // Assert
      expect(
        await screen.findByText(
          'Alias names that begin with aws/ are reserved for AWS managed keys.',
        ),
      ).toBeInTheDocument();
    });

    it('should refuse a typed alias/ prefix rather than double it', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi();
      renderApp(CREATE_PATH);
      await screen.findByText('Symmetric');
      await clickNext(user);
      await user.type(await screen.findByRole('textbox', { name: 'Alias' }), 'alias/orders');

      // Act
      await clickNext(user);

      // Assert
      expect(
        await screen.findByText('Enter the alias without "alias/". KMS adds it.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', kmsApiUrls.keys)).toEqual([]);
    });
  });

  describe('when the user creates an asymmetric key', () => {
    it('should ask for a key usage, then send the chosen spec and usage', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [`POST ${kmsApiUrls.keys}`]: { status: 201, body: { key: created } },
      });
      renderApp(CREATE_PATH);
      await user.click(await screen.findByRole('radio', { name: /^Asymmetric/ }));
      await clickNext(user);
      expect(await screen.findByText('Choose a key usage.')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('radio', { name: /^Sign and verify/ }));
      await user.click(screen.getByRole('radio', { name: 'ECC_NIST_P256' }));
      await finishWithAlias(user);

      // Assert
      await screen.findByText(/Your AWS KMS key was created/);
      const [body] = getRequestBodies(fetchMock, 'POST', kmsApiUrls.keys) as CreateKeyBody[];
      expect(body).toMatchObject({
        keySpec: 'ECC_NIST_P256',
        keyUsage: 'SIGN_VERIFY',
        origin: 'AWS_KMS',
      });
    });

    it('should not offer External for key specs whose material cannot be imported', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi();
      renderApp(CREATE_PATH);
      await user.click(await screen.findByRole('radio', { name: /^Asymmetric/ }));

      // Act
      await user.click(screen.getByRole('radio', { name: /^Encapsulate and decapsulate/ }));
      await user.click(screen.getByRole('button', { name: 'Advanced options' }));

      // Assert
      expect(screen.getByRole('radio', { name: /^External/ })).toBeDisabled();
    });
  });

  describe('when the user creates an HMAC key', () => {
    it('should send the HMAC spec with the MAC usage', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [`POST ${kmsApiUrls.keys}`]: { status: 201, body: { key: created } },
      });
      renderApp(CREATE_PATH);
      await user.click(await screen.findByRole('radio', { name: /^Generate and verify MAC/ }));

      // Act
      await user.click(screen.getByRole('radio', { name: 'HMAC_384' }));
      await finishWithAlias(user);

      // Assert
      await screen.findByText(/Your AWS KMS key was created/);
      const [body] = getRequestBodies(fetchMock, 'POST', kmsApiUrls.keys) as CreateKeyBody[];
      expect(body).toMatchObject({ keySpec: 'HMAC_384', keyUsage: 'GENERATE_VERIFY_MAC' });
    });
  });

  describe('when the user imports the key material', () => {
    it('should ask for the acknowledgement, then open the Key material tab', async () => {
      // Arrange
      const user = userEvent.setup();
      const importedKey = createKeyDetail(CUSTOMER_KEY_ID, {
        origin: 'EXTERNAL',
        keyState: 'PendingImport',
      });
      const fetchMock = mockWizardApi({
        [`POST ${kmsApiUrls.keys}`]: { status: 201, body: { key: created } },
        [kmsApiUrls.key(CUSTOMER_KEY_ID)]: { body: { key: importedKey } },
        [kmsApiUrls.key(CUSTOMER_KEY_ID, '/key-material')]: { body: { keyMaterials: [] } },
      });
      renderApp(CREATE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Advanced options' }));
      await user.click(screen.getByRole('radio', { name: /^External/ }));
      await clickNext(user);
      expect(
        await screen.findByText(
          'Confirm that you understand the implications of using imported key material.',
        ),
      ).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('checkbox', { name: /I understand the security/ }));
      await finishWithAlias(user);

      // Assert
      expect(await screen.findByText(/Import its key material to use it\./)).toBeInTheDocument();
      expect(await screen.findByRole('tab', { name: 'Key material' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      const [body] = getRequestBodies(fetchMock, 'POST', kmsApiUrls.keys) as CreateKeyBody[];
      expect(body).toMatchObject({ keySpec: 'SYMMETRIC_DEFAULT', origin: 'EXTERNAL' });
    });
  });

  describe('when the user edits the key policy in step 5', () => {
    it('should send the edited policy', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [`POST ${kmsApiUrls.keys}`]: { status: 201, body: { key: created } },
      });
      const policy = '{"Version":"2012-10-17","Statement":[]}';
      renderApp(CREATE_PATH);
      await screen.findByText('Symmetric');
      await clickNext(user);
      await user.type(await screen.findByRole('textbox', { name: 'Alias' }), 'orders');
      await clickNext(user);
      await clickNext(user);
      await clickNext(user);
      await user.click(await screen.findByRole('button', { name: 'Edit' }));

      // Act
      fireEvent.change(screen.getByLabelText('Key policy'), { target: { value: policy } });
      await clickNext(user);
      await user.click(await screen.findByRole('button', { name: 'Finish' }));

      // Assert
      await screen.findByText(/Your AWS KMS key was created/);
      const [body] = getRequestBodies(fetchMock, 'POST', kmsApiUrls.keys) as CreateKeyBody[];
      expect(body?.policy).toBe(policy);
    });

    it('should keep the user on step 5 while the policy is not JSON', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi();
      renderApp(CREATE_PATH);
      await screen.findByText('Symmetric');
      await clickNext(user);
      await user.type(await screen.findByRole('textbox', { name: 'Alias' }), 'orders');
      await clickNext(user);
      await clickNext(user);
      await clickNext(user);
      await user.click(await screen.findByRole('button', { name: 'Edit' }));

      // Act
      fireEvent.change(screen.getByLabelText('Key policy'), { target: { value: '{' } });
      await clickNext(user);

      // Assert
      expect(await screen.findByText('The policy is not valid JSON.')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Finish' })).not.toBeInTheDocument();
    });
  });
});
