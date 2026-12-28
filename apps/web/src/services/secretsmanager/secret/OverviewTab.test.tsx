import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { PolicyService } from '../../iam/policy-visual/policy-actions-api';
import { POLICY_ACTIONS_URL } from '../../iam/policy-visual/policy-actions-test-data';
import { secretsManagerPaths } from '../secretsmanager-paths';
import {
  createSecretDetail,
  CUSTOMER_KEY_ARN,
  POLICY_VALIDATE_URL,
  secretApiUrl,
} from '../secretsmanager-test-data';
import {
  createSecretValue,
  SECRET_NAME,
  SECRET_STRING,
  secretPageRoutes,
} from './secret-page-test-data';

const PAGE_PATH = secretsManagerPaths.secret(SECRET_NAME);
const VALUE_URL = secretApiUrl(SECRET_NAME, '/value');
const POLICY_URL = secretApiUrl(SECRET_NAME, '/policy');
const POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Effect: 'Allow',
      Principal: { AWS: 'arn:aws:iam::000000000000:root' },
      Action: 'secretsmanager:GetSecretValue',
      Resource: '*',
    },
  ],
});

const ROLE_ARN = 'arn:aws:iam::000000000000:role/app';
const POLICY_SERVICES: PolicyService[] = [
  {
    prefix: 'secretsmanager',
    name: 'Secrets Manager',
    actions: [
      { name: 'GetSecretValue', accessLevel: 'Read' },
      { name: 'PutSecretValue', accessLevel: 'Write' },
    ],
  },
];

type User = ReturnType<typeof userEvent.setup>;

async function chooseAction(user: User, action: string): Promise<HTMLElement> {
  await user.click(await screen.findByRole('button', { name: 'Secret details actions' }));
  await user.click(screen.getByRole('menuitem', { name: action }));
  return screen.findByRole('dialog');
}

describe('Secret page Overview tab', () => {
  describe('Secret value', () => {
    it('should not read the value until it is retrieved, and hide it again', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME), {
          [VALUE_URL]: { body: { value: createSecretValue() } },
        }),
      );
      renderApp(PAGE_PATH);
      const retrieve = await screen.findByRole('button', { name: 'Retrieve secret value' });
      expect(getRequestBodies(fetchMock, 'GET', VALUE_URL)).toHaveLength(0);

      // Act
      await user.click(retrieve);

      // Assert
      const table = await screen.findByRole('table', { name: 'Secret key/value pairs' });
      expect(within(table).getByText('username')).toBeInTheDocument();
      expect(within(table).getByText('old-password')).toBeInTheDocument();
      await user.click(screen.getByRole('tab', { name: 'Plaintext' }));
      expect(screen.getByLabelText('Secret value')).toHaveTextContent('"password": "old-password"');
      await user.click(screen.getByRole('button', { name: 'Hide secret value' }));
      expect(screen.queryByText(/old-password/)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Retrieve secret value' })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'GET', VALUE_URL)).toHaveLength(1);
    });

    it('should show plain text only on the Plaintext tab', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME), {
          [VALUE_URL]: { body: { value: createSecretValue({ secretString: 'just-a-token' }) } },
        }),
      );
      renderApp(PAGE_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Retrieve secret value' }));

      // Assert
      expect(await screen.findByLabelText('Secret value')).toHaveTextContent('just-a-token');
      expect(screen.queryByRole('tab', { name: 'Key/value' })).not.toBeInTheDocument();
    });

    it('should say that a binary value is not shown', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME), {
          [VALUE_URL]: {
            body: { value: createSecretValue({ secretString: null, isBinary: true }) },
          },
        }),
      );
      renderApp(PAGE_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Retrieve secret value' }));

      // Assert
      expect(
        await screen.findByText('This secret holds binary data, which the console does not show.'),
      ).toBeInTheDocument();
    });

    it('should store the edited value and retrieve it again', async () => {
      // Arrange
      const user = userEvent.setup();
      let stored = SECRET_STRING;
      const fetchMock = mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME), {
          [`GET ${VALUE_URL}`]: () => ({
            body: { value: createSecretValue({ secretString: stored }) },
          }),
          [`PUT ${VALUE_URL}`]: ({ body }) => {
            stored = (body as { secretString: string }).secretString;
            return { status: 204 };
          },
        }),
      );
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Retrieve secret value' }));
      await user.click(await screen.findByRole('button', { name: 'Edit' }));
      const dialog = await screen.findByRole('dialog', { name: 'Edit secret value' });
      const password = within(dialog).getByRole('textbox', { name: 'Secret value 2' });

      // Act
      await user.clear(password);
      await user.type(password, 'new-password');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Secret value of ${SECRET_NAME} updated.`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', VALUE_URL)).toEqual([
        {
          secretString: JSON.stringify({ username: 'admin', password: 'new-password' }),
          loaded: { versionId: 'v1-current' },
        },
      ]);
      expect(await screen.findByText('new-password')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'GET', VALUE_URL)).toHaveLength(2);
    });

    it('should say that the value was rotated meanwhile and store the typed one then', async () => {
      // Arrange
      const user = userEvent.setup();
      const secretUrl = secretApiUrl(SECRET_NAME);
      const secret = createSecretDetail(SECRET_NAME, {
        versionStages: { 'v1-current': ['AWSCURRENT'] },
      });
      const fetchMock = mockApi(
        secretPageRoutes(secret, {
          [VALUE_URL]: { body: { value: createSecretValue() } },
          ...changedElsewhere({
            read: `GET ${secretUrl}`,
            save: `PUT ${VALUE_URL}`,
            before: { secret },
            after: {
              secret: {
                ...secret,
                versionStages: { 'v1-current': ['AWSPREVIOUS'], v2: ['AWSCURRENT'] },
              },
            },
          }),
        }),
      );
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Retrieve secret value' }));
      await user.click(await screen.findByRole('button', { name: 'Edit' }));
      const dialog = await screen.findByRole('dialog', { name: 'Edit secret value' });
      const password = within(dialog).getByRole('textbox', { name: 'Secret value 2' });
      await user.clear(password);
      await user.type(password, 'typed');

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await within(dialog).findByText('The secret value changed since you opened this page'),
      ).toBeInTheDocument();
      expect(password).toHaveValue('typed');

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText(`Secret value of ${SECRET_NAME} updated.`);
      const secretString = JSON.stringify({ username: 'admin', password: 'typed' });
      expect(getRequestBodies(fetchMock, 'PUT', VALUE_URL)).toEqual([
        { secretString, loaded: { versionId: 'v1-current' } },
        { secretString, loaded: { versionId: 'v2' } },
      ]);
    });

    it('should store nothing when the value was not changed', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME), {
          [VALUE_URL]: { body: { value: createSecretValue() } },
        }),
      );
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Retrieve secret value' }));
      await user.click(await screen.findByRole('button', { name: 'Edit' }));
      const dialog = await screen.findByRole('dialog', { name: 'Edit secret value' });

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Edit secret value' })).toBeNull(),
      );
      expect(getRequestBodies(fetchMock, 'PUT', VALUE_URL)).toEqual([]);
    });
  });

  describe('Secret details actions', () => {
    it('should save the edited description', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME, { description: 'Old' }), {
          [`PATCH ${secretApiUrl(SECRET_NAME)}`]: { status: 204 },
        }),
      );
      renderApp(PAGE_PATH);
      const dialog = await chooseAction(user, 'Edit description');
      const description = within(dialog).getByRole('textbox', { name: 'Description' });

      // Act
      await user.clear(description);
      await user.type(description, 'Primary database');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Description of secret ${SECRET_NAME} updated.`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', secretApiUrl(SECRET_NAME))).toEqual([
        { description: 'Primary database' },
      ]);
    });

    it('should refuse a description longer than 250 characters', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(secretPageRoutes(createSecretDetail(SECRET_NAME)));
      renderApp(PAGE_PATH);
      const dialog = await chooseAction(user, 'Edit description');

      // Act
      fireEvent.change(within(dialog).getByRole('textbox', { name: 'Description' }), {
        target: { value: 'x'.repeat(251) },
      });
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        within(dialog).getByText('The description can have at most 250 characters.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', secretApiUrl(SECRET_NAME))).toEqual([]);
    });

    it('should send the chosen customer managed key', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME), {
          [`PATCH ${secretApiUrl(SECRET_NAME)}`]: { status: 204 },
        }),
      );
      renderApp(PAGE_PATH);
      const dialog = await chooseAction(user, 'Edit encryption key');

      // Act
      await user.click(within(dialog).getByRole('button', { name: /aws\/secretsmanager/ }));
      await user.click(within(dialog).getByRole('option', { name: /lc-app/ }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Encryption key of secret ${SECRET_NAME} updated.`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', secretApiUrl(SECRET_NAME))).toEqual([
        { kmsKeyId: CUSTOMER_KEY_ARN },
      ]);
    });

    it('should send the default key by its alias, since no key means no change', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME, { kmsKeyId: CUSTOMER_KEY_ARN }), {
          [`PATCH ${secretApiUrl(SECRET_NAME)}`]: { status: 204 },
        }),
      );
      renderApp(PAGE_PATH);
      const dialog = await chooseAction(user, 'Edit encryption key');

      // Act
      await user.click(within(dialog).getByRole('button', { name: /lc-app/ }));
      await user.click(within(dialog).getByRole('option', { name: /aws\/secretsmanager/ }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PATCH', secretApiUrl(SECRET_NAME))).toEqual([
          { kmsKeyId: 'alias/aws/secretsmanager' },
        ]),
      );
    });

    it('should schedule the deletion with a 30 day window and return to the list', async () => {
      // Arrange
      const user = userEvent.setup();
      const deleteUrl = secretApiUrl(SECRET_NAME, '?recoveryWindowInDays=30');
      const fetchMock = mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME), {
          [`DELETE ${deleteUrl}`]: {
            body: { deletion: { deletionDate: '2026-12-21T09:10:37.861Z' } },
          },
        }),
      );
      renderApp(PAGE_PATH);
      const dialog = await chooseAction(user, 'Delete secret');
      expect(within(dialog).getByRole('spinbutton', { name: 'Waiting period' })).toHaveValue(30);
      expect(within(dialog).getByText(/This secret has never been accessed\./)).toBeVisible();

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Schedule deletion' }));

      // Assert
      expect(
        await screen.findByText(
          `Secret ${SECRET_NAME} is scheduled for deletion on December 21, 2026 at 09:10:37.`,
        ),
      ).toBeInTheDocument();
      await waitFor(() => expect(document.title).toBe('Secrets | Secrets Manager | us-east-1'));
      expect(getRequestBodies(fetchMock, 'DELETE', deleteUrl)).toHaveLength(1);
    });

    it('should show the emulator refusal inside the deletion modal', async () => {
      // Arrange
      const user = userEvent.setup();
      const message = `You can't delete secret ${SECRET_NAME} that still has replica regions [eu-west-1]`;
      mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME), {
          [`DELETE ${secretApiUrl(SECRET_NAME, '?recoveryWindowInDays=7')}`]: {
            status: 400,
            body: errorBody('InvalidRequestException', message),
          },
        }),
      );
      renderApp(PAGE_PATH);
      const dialog = await chooseAction(user, 'Delete secret');
      const waitingPeriod = within(dialog).getByRole('spinbutton', {
        name: 'Waiting period',
      });

      // Act
      await user.clear(waitingPeriod);
      await user.type(waitingPeriod, '7');
      await user.click(within(dialog).getByRole('button', { name: 'Schedule deletion' }));

      // Assert
      expect(await within(dialog).findByText(message)).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: SECRET_NAME })).toBeInTheDocument();
    });

    it('should refuse a waiting period outside 7 to 30 days', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(secretPageRoutes(createSecretDetail(SECRET_NAME)));
      renderApp(PAGE_PATH);
      const dialog = await chooseAction(user, 'Delete secret');
      const waitingPeriod = within(dialog).getByRole('spinbutton', {
        name: 'Waiting period',
      });

      // Act
      await user.clear(waitingPeriod);
      await user.type(waitingPeriod, '31');
      await user.click(within(dialog).getByRole('button', { name: 'Schedule deletion' }));

      // Assert
      expect(within(dialog).getAllByText('Must be from 7 to 30 days.')).toHaveLength(2);
    });
  });

  describe('Resource permissions', () => {
    it('should validate and save a new resource policy', async () => {
      // Arrange
      const user = userEvent.setup();
      let storedPolicy: string | null = null;
      const fetchMock = mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME), {
          [`GET ${POLICY_URL}`]: () => ({ body: { policy: storedPolicy } }),
          [`PUT ${POLICY_URL}`]: ({ body }) => {
            storedPolicy = (body as { policy: string }).policy;
            return { status: 204 };
          },
          [`POST ${POLICY_VALIDATE_URL}`]: { body: { validation: { valid: true, errors: [] } } },
        }),
      );
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Edit permissions' }));

      // Act
      fireEvent.change(screen.getByLabelText('Resource policy'), { target: { value: POLICY } });
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Resource policy of secret ${SECRET_NAME} saved.`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', POLICY_VALIDATE_URL)).toEqual([
        { policy: POLICY, secretId: SECRET_NAME },
      ]);
      expect(getRequestBodies(fetchMock, 'PUT', POLICY_URL)).toEqual([
        { policy: POLICY, loaded: null },
      ]);
      expect(await screen.findByRole('button', { name: 'Delete' })).toBeInTheDocument();
    });

    it('should write a new statement from the form into the policy', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME), {
          [`GET ${POLICY_URL}`]: { body: { policy: null } },
          [`PUT ${POLICY_URL}`]: { status: 204 },
          [`POST ${POLICY_VALIDATE_URL}`]: { body: { validation: { valid: true, errors: [] } } },
          [POLICY_ACTIONS_URL]: { body: { services: POLICY_SERVICES } },
        }),
      );
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Edit permissions' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Add new statement' }));
      await user.click(await screen.findByRole('button', { name: 'Add principal' }));
      await user.type(screen.getByRole('textbox', { name: 'Principal 1' }), ROLE_ARN);
      await user.click(screen.getByRole('button', { name: /^Actions .*Choose actions/ }));
      await user.click(await screen.findByRole('option', { name: 'GetSecretValue' }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText(`Resource policy of secret ${SECRET_NAME} saved.`);
      const [saved] = getRequestBodies(fetchMock, 'PUT', POLICY_URL) as { policy: string }[];
      expect(JSON.parse(saved?.policy ?? '')).toEqual({
        Version: '2012-10-17',
        Statement: [
          {
            Sid: 'Statement1',
            Effect: 'Allow',
            Principal: { AWS: ROLE_ARN },
            Action: ['secretsmanager:GetSecretValue'],
            Resource: '*',
          },
        ],
      });
    });

    describe('when a row of the statement form is not complete', () => {
      const stored = {
        Statement: {
          Effect: 'Allow',
          Principal: { AWS: ROLE_ARN },
          Action: 'secretsmanager:GetSecretValue',
          Resource: '*',
          Condition: {
            IpAddress: { 'aws:SourceIp': '10.0.0.0/8' },
            Bool: { 'aws:SecureTransport': true },
            StringEquals: { 'aws:PrincipalTag/team': [] },
          },
        },
      };

      async function openStatement(user: User) {
        const fetchMock = mockApi(
          secretPageRoutes(createSecretDetail(SECRET_NAME), {
            [`GET ${POLICY_URL}`]: { body: { policy: JSON.stringify(stored) } },
            [`PUT ${POLICY_URL}`]: { status: 204 },
            [`POST ${POLICY_VALIDATE_URL}`]: { body: { validation: { valid: true, errors: [] } } },
            [POLICY_ACTIONS_URL]: { body: { services: POLICY_SERVICES } },
          }),
        );
        renderApp(PAGE_PATH);
        await user.click(await screen.findByRole('button', { name: 'Edit permissions' }));
        await user.click(screen.getByRole('button', { name: /^Select a statement/ }));
        await user.click(await screen.findByRole('option', { name: 'Statement 1' }));
        await screen.findByRole('textbox', { name: 'Condition value 1' });
        return fetchMock;
      }

      it.each<[string, (user: User) => Promise<void>, RegExp]>([
        [
          'a condition gets the operator and key of another one',
          async (user) => {
            const key = screen.getByRole('textbox', { name: 'Condition key 2' });
            await user.clear(key);
            await user.type(key, 'aws:SourceIp');
            await user.click(screen.getByRole('button', { name: /Operator 2/ }));
            await user.click(await screen.findByRole('option', { name: 'IpAddress' }));
          },
          /^Another condition has this operator and key already\./,
        ],
        [
          'the value of a condition is empty',
          (user) => user.clear(screen.getByRole('textbox', { name: 'Condition value 1' })),
          /^Enter a value, or remove the condition\./,
        ],
        [
          'a principal is empty',
          (user) => user.clear(screen.getByRole('textbox', { name: 'Principal 1' })),
          /^Enter a principal, or remove the row\./,
        ],
      ])('should save nothing while %s', async (_title, edit, message) => {
        // Arrange
        const user = userEvent.setup();
        const fetchMock = await openStatement(user);

        // Act
        await edit(user);
        await user.click(screen.getByRole('button', { name: 'Save' }));

        // Assert
        expect(screen.getByText(message)).toBeInTheDocument();
        expect(
          screen.getByText('Statement 1: complete or remove the rows with an error.'),
        ).toBeInTheDocument();
        expect(getRequestBodies(fetchMock, 'PUT', POLICY_URL)).toEqual([]);
        const editor = screen.getByLabelText<HTMLTextAreaElement>('Resource policy');
        expect(JSON.parse(editor.value)).toHaveProperty(
          'Statement.Condition.IpAddress',
          stored.Statement.Condition.IpAddress,
        );

        // Act: another statement would drop the row, so it has to wait too
        await user.click(screen.getByRole('button', { name: 'Add new statement' }));

        // Assert
        expect(
          screen.getByText('Complete or remove the rows with an error first.'),
        ).toBeInTheDocument();
        expect(screen.getByText(message)).toBeInTheDocument();
      });

      it('should save the edited condition and leave the rest of the policy alone', async () => {
        // Arrange
        const user = userEvent.setup();
        const fetchMock = await openStatement(user);
        const value = screen.getByRole('textbox', { name: 'Condition value 1' });

        // Act
        await user.clear(value);
        await user.type(value, '192.168.0.0/16');
        await user.click(screen.getByRole('button', { name: 'Save' }));

        // Assert
        await screen.findByText(`Resource policy of secret ${SECRET_NAME} saved.`);
        const [saved] = getRequestBodies(fetchMock, 'PUT', POLICY_URL) as { policy: string }[];
        expect(JSON.stringify(JSON.parse(saved?.policy ?? ''))).toBe(
          JSON.stringify(stored).replace('10.0.0.0/8', '192.168.0.0/16'),
        );
      });
    });

    it('should name what a new statement still needs', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME), {
          [`GET ${POLICY_URL}`]: { body: { policy: null } },
          [POLICY_ACTIONS_URL]: { body: { services: POLICY_SERVICES } },
        }),
      );
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Edit permissions' }));
      await user.click(screen.getByRole('button', { name: 'Add new statement' }));
      await user.click(await screen.findByRole('radio', { name: 'Specific' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      expect(screen.getByText('Statement1: add a principal.')).toBeInTheDocument();
      expect(screen.getByText('Statement1: choose at least one action.')).toBeInTheDocument();
      expect(screen.getByText('Add a principal.')).toBeInTheDocument();
      expect(screen.getByText('Choose at least one action.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', POLICY_VALIDATE_URL)).toEqual([]);
    });

    it('should leave a policy that has a key twice to the JSON editor', async () => {
      // Arrange
      const user = userEvent.setup();
      const stored = POLICY.replace(
        '"Resource":"*"',
        '"Resource":"*","Condition":{"StringEquals":{"aws:a":"1"},"StringEquals":{"aws:b":"2"}}',
      );
      mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME), {
          [`GET ${POLICY_URL}`]: { body: { policy: stored } },
        }),
      );
      renderApp(PAGE_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Edit permissions' }));

      // Assert
      expect(screen.getByLabelText('Resource policy')).toHaveValue(stored);
      expect(
        screen.getByText(/JSON editor only, because it has the key StringEquals twice/),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Add new statement' })).toBeDisabled();
    });

    it('should follow the text that is typed in the editor', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME), {
          [`GET ${POLICY_URL}`]: { body: { policy: POLICY } },
          [POLICY_ACTIONS_URL]: { body: { services: POLICY_SERVICES } },
        }),
      );
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Edit permissions' }));
      await user.click(screen.getByRole('button', { name: /^Select a statement/ }));
      await user.click(await screen.findByRole('option', { name: 'Statement 1' }));
      expect(await screen.findByRole('radio', { name: 'Allow' })).toBeChecked();
      const editor = screen.getByLabelText('Resource policy');

      // Act and assert
      fireEvent.change(editor, { target: { value: POLICY.replace('Allow', 'Deny') } });
      expect(screen.getByRole('radio', { name: 'Deny' })).toBeChecked();

      fireEvent.change(editor, { target: { value: POLICY.replace('GetSecretValue', 'Get*') } });
      expect(
        screen.getByText(/JSON editor only, because it uses action wildcards\./),
      ).toBeInTheDocument();

      fireEvent.change(editor, { target: { value: '{' } });
      expect(screen.getByText(/^The policy is not valid JSON\./)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Add new statement' })).toBeDisabled();

      fireEvent.change(editor, { target: { value: POLICY } });
      await user.click(screen.getByRole('button', { name: 'Remove statement' }));
      expect(JSON.parse((editor as HTMLTextAreaElement).value)).toMatchObject({ Statement: [] });
    });

    it('should show the policy that was stored meanwhile and replace it with a second save', async () => {
      // Arrange
      const user = userEvent.setup();
      const elsewhere = POLICY.replace('GetSecretValue', 'DescribeSecret');
      const fetchMock = mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME), {
          ...changedElsewhere({
            read: `GET ${POLICY_URL}`,
            save: `PUT ${POLICY_URL}`,
            before: { policy: null },
            after: { policy: elsewhere },
          }),
          [`POST ${POLICY_VALIDATE_URL}`]: { body: { validation: { valid: true, errors: [] } } },
        }),
      );
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Edit permissions' }));
      fireEvent.change(screen.getByLabelText('Resource policy'), { target: { value: POLICY } });

      // Act
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText('The resource policy changed since you opened this page'),
      ).toBeInTheDocument();
      expect(screen.getByLabelText('Stored resource policy')).toHaveTextContent('DescribeSecret');
      expect(screen.getByLabelText('Resource policy')).toHaveValue(POLICY);

      // Act
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText(`Resource policy of secret ${SECRET_NAME} saved.`);
      expect(getRequestBodies(fetchMock, 'PUT', POLICY_URL)).toEqual([
        { policy: POLICY, loaded: null },
        { policy: POLICY, loaded: elsewhere },
      ]);
    });

    it('should keep the typed policy while another tab is open', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(secretPageRoutes(createSecretDetail(SECRET_NAME)));
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Edit permissions' }));
      fireEvent.change(screen.getByLabelText('Resource policy'), { target: { value: POLICY } });

      // Act
      await user.click(screen.getByRole('tab', { name: 'Tags' }));
      await screen.findByRole('button', { name: 'Edit tags' });
      await user.click(screen.getByRole('tab', { name: 'Overview' }));

      // Assert
      expect(await screen.findByLabelText('Resource policy')).toHaveValue(POLICY);
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    });

    it.each([
      [null, 'Enter a policy. To go on without a policy, choose Cancel.'],
      [POLICY, 'Enter a policy. To take the policy off the secret, choose Cancel and then Delete.'],
    ])('should ask for a policy when the text is empty (stored: %s)', async (policy, message) => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME), {
          [`GET ${POLICY_URL}`]: { body: { policy } },
        }),
      );
      renderApp(PAGE_PATH);
      if (policy) await screen.findByRole('button', { name: 'Delete' });
      await user.click(await screen.findByRole('button', { name: 'Edit permissions' }));
      fireEvent.change(screen.getByLabelText('Resource policy'), { target: { value: ' ' } });

      // Act
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      expect(screen.getByText(message)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', POLICY_VALIDATE_URL)).toEqual([]);
    });

    it('should delete the resource policy after a confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        secretPageRoutes(createSecretDetail(SECRET_NAME), {
          [`GET ${POLICY_URL}`]: { body: { policy: POLICY } },
          [`DELETE ${POLICY_URL}`]: { status: 204 },
        }),
      );
      renderApp(PAGE_PATH);
      expect(await screen.findByLabelText('Resource policy')).toHaveTextContent(
        'secretsmanager:GetSecretValue',
      );
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete resource policy' });

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText(`Resource policy of secret ${SECRET_NAME} deleted.`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', POLICY_URL)).toHaveLength(1);
    });
  });

  describe('Sample code', () => {
    it('should show code that reads this secret, and how it reaches the emulator', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(secretPageRoutes(createSecretDetail(SECRET_NAME)));
      renderApp(PAGE_PATH);
      expect(await screen.findByLabelText('Source code')).toHaveTextContent(
        `cache.get_secret_string("${SECRET_NAME}")`,
      );

      // Act
      await user.click(screen.getByRole('tab', { name: 'SDK Clients' }));

      // Assert
      expect(screen.getByLabelText('Source code')).toHaveTextContent(
        `new GetSecretValueCommand({ SecretId: "${SECRET_NAME}" })`,
      );
      expect(screen.getByLabelText('Commands')).toHaveTextContent('export NODE_EXTRA_CA_CERTS=');

      // Act
      await user.click(screen.getByRole('button', { name: 'Python 3' }));

      // Assert
      expect(screen.getByLabelText('Source code')).toHaveTextContent(
        `client.get_secret_value(SecretId="${SECRET_NAME}")`,
      );
      expect(screen.getByLabelText('Commands')).toHaveTextContent('export AWS_CA_BUNDLE=');
    });
  });
});
