import { screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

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
  });
});
