import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { doubleClickNext } from '../../../test/double-click';
import {
  errorBody,
  getRequestBodies,
  mockApi,
  type MockApiRequest,
  renderApp,
} from '../../../test/test-utils';
import { POLICY_ACTIONS_URL } from '../../iam/policy-visual/policy-actions-test-data';
import {
  createDatabase,
  createSecretDetail,
  createSecretSummary,
  CUSTOMER_KEY_ARN,
  databasesUrl,
  ENCRYPTION_KEYS_URL,
  encryptionKeys,
  LAMBDA_FUNCTIONS_URL,
  POLICY_VALIDATE_URL,
  ROTATION_FUNCTION,
  SECRETS_LIST_URL,
  secretApiUrl,
  secretArn,
} from '../secretsmanager-test-data';
import { REVIEW_CONTAINER_TEST_ID } from './ReviewStep';

const STORE_PATH = '/secretsmanager/newsecret';
const SECRET_NAME = 'prod/orders';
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

const ordersInstance = createDatabase('lc-sm-orders', {
  engine: 'aurora-postgresql',
  dbName: 'orders',
});
const docsCluster = createDatabase('lc-sm-docs', { engine: 'docdb', port: 27017 });

function createdSecret({ body }: MockApiRequest) {
  const { name } = body as { name: string };
  return { status: 201, body: { secret: { arn: secretArn(name), name, versionId: 'v1' } } };
}

function mockWizardApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [ENCRYPTION_KEYS_URL]: { body: { keys: encryptionKeys } },
    [databasesUrl('rds')]: { body: { databases: [ordersInstance] } },
    [databasesUrl('docdb')]: { body: { databases: [docsCluster] } },
    [LAMBDA_FUNCTIONS_URL]: { body: { functions: [ROTATION_FUNCTION] } },
    [`POST ${SECRETS_LIST_URL}`]: createdSecret,
    // The secret page the wizard lands on
    [secretApiUrl(SECRET_NAME)]: { body: { secret: createSecretDetail(SECRET_NAME) } },
    ...extraRoutes,
  });
}

async function clickNext(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Next' }));
}

async function chooseSecretType(user: UserEvent, label: string): Promise<void> {
  await user.click(await screen.findByRole('radio', { name: new RegExp(label) }));
}

async function enterCredentials(user: UserEvent): Promise<void> {
  await user.type(await screen.findByLabelText('User name'), 'admin');
  await user.type(screen.getByLabelText('Password'), 'p@ss');
}

/** From step 2: names the secret, skips rotation and stores it. */
async function nameAndStore(user: UserEvent, name = SECRET_NAME): Promise<void> {
  await user.type(await screen.findByLabelText('Secret name'), name);
  await clickNext(user);
  await screen.findByRole('checkbox', { name: 'Automatic rotation' });
  await clickNext(user);
  await user.click(await screen.findByRole('button', { name: 'Store' }));
}

function storedSecretStrings(fetchMock: ReturnType<typeof mockApi>): string[] {
  return getRequestBodies(fetchMock, 'POST', SECRETS_LIST_URL).map(
    (body) => (body as { secretString: string }).secretString,
  );
}

describe('StoreSecretPage', () => {
  describe('when storing an other type of secret', () => {
    it('should store the key/value rows and open the secret page', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi();
      renderApp(STORE_PATH);
      await chooseSecretType(user, 'Other type of secret');
      await user.type(screen.getByLabelText('Secret key 1'), 'apiKey');
      await user.type(screen.getByLabelText('Secret value 1'), 'abc');
      await clickNext(user);

      // Act
      await nameAndStore(user);

      // Assert
      expect(await screen.findByText(`Secret ${SECRET_NAME} stored.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', SECRETS_LIST_URL)).toEqual([
        { name: SECRET_NAME, secretString: '{"apiKey":"abc"}' },
      ]);
      // The wizard stays up until the lazy secret page has loaded
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: 'Store' })).not.toBeInTheDocument(),
      );
    });

    it('should store nothing for a double click on "Next" before the review', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi();
      renderApp(STORE_PATH);
      await chooseSecretType(user, 'Other type of secret');
      await user.type(screen.getByLabelText('Secret key 1'), 'apiKey');
      await clickNext(user);
      await user.type(await screen.findByLabelText('Secret name'), SECRET_NAME);
      await clickNext(user);
      await screen.findByRole('checkbox', { name: 'Automatic rotation' });

      // Act
      await doubleClickNext('Store');

      // Assert
      expect(await screen.findByRole('button', { name: 'Store' })).toBeEnabled();
      expect(getRequestBodies(fetchMock, 'POST', SECRETS_LIST_URL)).toEqual([]);
    });

    it('should store the plaintext as typed', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi();
      renderApp(STORE_PATH);
      await chooseSecretType(user, 'Other type of secret');
      await user.click(screen.getByRole('tab', { name: 'Plaintext' }));
      fireEvent.change(screen.getByLabelText('Plaintext secret value'), {
        target: { value: 'token-123' },
      });
      await clickNext(user);

      // Act
      await nameAndStore(user);

      // Assert
      await screen.findByText(`Secret ${SECRET_NAME} stored.`);
      expect(storedSecretStrings(fetchMock)).toEqual(['token-123']);
    });

    it('should stay on step 1 while a key is empty', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi();
      renderApp(STORE_PATH);
      await chooseSecretType(user, 'Other type of secret');

      // Act
      await clickNext(user);

      // Assert
      expect(await screen.findByText('Enter a secret key.')).toBeVisible();
      expect(screen.queryByLabelText('Secret name')).not.toBeInTheDocument();
    });
  });

  describe('when storing database credentials', () => {
    it('should store only the user name and password when no RDS instance is chosen', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi();
      renderApp(STORE_PATH);
      await enterCredentials(user);
      await screen.findByRole('radio', { name: 'Select lc-sm-orders' });
      await clickNext(user);

      // Act
      await nameAndStore(user);

      // Assert
      await screen.findByText(`Secret ${SECRET_NAME} stored.`);
      expect(getRequestBodies(fetchMock, 'POST', SECRETS_LIST_URL)).toEqual([
        { name: SECRET_NAME, secretString: '{"username":"admin","password":"p@ss"}' },
      ]);
    });

    it('should store the connection details of the chosen RDS instance', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi();
      renderApp(STORE_PATH);
      await enterCredentials(user);
      await user.click(await screen.findByRole('radio', { name: 'Select lc-sm-orders' }));
      await clickNext(user);

      // Act
      await nameAndStore(user);

      // Assert
      await screen.findByText(`Secret ${SECRET_NAME} stored.`);
      expect(storedSecretStrings(fetchMock).map((value) => JSON.parse(value))).toEqual([
        {
          username: 'admin',
          password: 'p@ss',
          engine: 'postgres',
          host: '127.0.0.1',
          port: 9304,
          dbname: 'orders',
          dbInstanceIdentifier: 'lc-sm-orders',
        },
      ]);
    });

    it('should store only the credentials again when the chosen instance is cleared', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi();
      renderApp(STORE_PATH);
      await enterCredentials(user);
      await user.click(await screen.findByRole('radio', { name: 'Select lc-sm-orders' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Clear selection' }));
      await clickNext(user);
      await nameAndStore(user);

      // Assert
      await screen.findByText(`Secret ${SECRET_NAME} stored.`);
      expect(storedSecretStrings(fetchMock)).toEqual(['{"username":"admin","password":"p@ss"}']);
      expect(screen.queryByRole('button', { name: 'Clear selection' })).not.toBeInTheDocument();
    });

    it('should store engine mongo with ssl for the chosen DocumentDB cluster', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi();
      renderApp(STORE_PATH);
      await chooseSecretType(user, 'Credentials for Amazon DocumentDB database');
      await enterCredentials(user);
      await user.click(await screen.findByRole('radio', { name: 'Select lc-sm-docs' }));
      await clickNext(user);

      // Act
      await nameAndStore(user);

      // Assert
      await screen.findByText(`Secret ${SECRET_NAME} stored.`);
      expect(storedSecretStrings(fetchMock).map((value) => JSON.parse(value))).toEqual([
        {
          username: 'admin',
          password: 'p@ss',
          engine: 'mongo',
          host: '127.0.0.1',
          port: 27017,
          ssl: true,
          dbClusterIdentifier: 'lc-sm-docs',
        },
      ]);
    });

    it('should store the other database fields with the port as a number', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi();
      renderApp(STORE_PATH);
      await chooseSecretType(user, 'Credentials for other database');
      expect(screen.getByRole('link', { name: /^Add new key/ })).toHaveAttribute(
        'href',
        '/kms/keys',
      );
      await enterCredentials(user);
      await user.click(screen.getByRole('radio', { name: 'PostgreSQL' }));
      await user.type(screen.getByLabelText('Server address'), 'db.internal');
      await user.type(screen.getByLabelText('Database name'), 'orders');
      await user.type(screen.getByLabelText('Port'), '5432');
      await clickNext(user);

      // Act
      await nameAndStore(user);

      // Assert
      await screen.findByText(`Secret ${SECRET_NAME} stored.`);
      expect(storedSecretStrings(fetchMock).map((value) => JSON.parse(value))).toEqual([
        {
          username: 'admin',
          password: 'p@ss',
          engine: 'postgres',
          host: 'db.internal',
          port: 5432,
          dbname: 'orders',
        },
      ]);
    });

    it('should store the secret that performs the rotation with alternating users', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [SECRETS_LIST_URL]: { body: { secrets: [createSecretSummary('admin')] } },
        [`PUT ${secretApiUrl(SECRET_NAME, '/rotation')}`]: { status: 204 },
      });
      renderApp(STORE_PATH);
      await chooseSecretType(user, 'Credentials for other database');
      await enterCredentials(user);
      await user.click(screen.getByRole('radio', { name: 'MySQL' }));
      await clickNext(user);
      await user.type(await screen.findByLabelText('Secret name'), SECRET_NAME);
      await clickNext(user);
      await user.click(await screen.findByRole('checkbox', { name: 'Automatic rotation' }));
      await user.click(screen.getByRole('button', { name: /^Lambda rotation function/ }));
      await user.click(await screen.findByRole('option', { name: ROTATION_FUNCTION.functionName }));

      // Act
      await user.click(screen.getByRole('radio', { name: 'Alternating users' }));
      await user.click(screen.getByRole('button', { name: /^Secret that performs rotation/ }));
      await user.click(await screen.findByRole('option', { name: 'admin' }));
      await clickNext(user);
      const rotationFunction = within(await findContainer('Rotation function'));
      expect(rotationFunction.getByText('admin')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Store' }));

      // Assert
      await screen.findByText(`Secret ${SECRET_NAME} stored.`);
      expect(storedSecretStrings(fetchMock).map((value) => JSON.parse(value))).toEqual([
        { username: 'admin', password: 'p@ss', engine: 'mysql', masterarn: secretArn('admin') },
      ]);
    });

    it('should send the customer managed key that was chosen', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi();
      renderApp(STORE_PATH);
      await chooseSecretType(user, 'Credentials for Amazon Redshift data warehouse');
      await enterCredentials(user);
      await user.click(screen.getByRole('button', { name: /^Encryption key/ }));
      await user.click(await screen.findByRole('option', { name: /lc-app/ }));
      await clickNext(user);

      // Act
      await nameAndStore(user);

      // Assert
      await screen.findByText(`Secret ${SECRET_NAME} stored.`);
      expect(getRequestBodies(fetchMock, 'POST', SECRETS_LIST_URL)).toEqual([
        {
          name: SECRET_NAME,
          kmsKeyId: CUSTOMER_KEY_ARN,
          secretString: '{"username":"admin","password":"p@ss"}',
        },
      ]);
    });

    it('should stay on step 1 while the user name and password are empty', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi();
      renderApp(STORE_PATH);
      await screen.findByLabelText('User name');

      // Act
      await clickNext(user);

      // Assert
      expect(await screen.findByText('Enter a user name.')).toBeVisible();
      expect(screen.getByText('Enter a password.')).toBeVisible();
    });
  });

  describe('when the secret name is checked', () => {
    it('should stay on step 2 while the name holds a character that is not allowed', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi();
      renderApp(STORE_PATH);
      await enterCredentials(user);
      await clickNext(user);
      await user.type(await screen.findByLabelText('Secret name'), 'my secret');

      // Act
      await clickNext(user);

      // Assert
      const nameField = screen.getByLabelText('Secret name');
      expect(nameField).toBeVisible();
      expect(nameField).toHaveAttribute('aria-invalid', 'true');
      expect(getRequestBodies(fetchMock, 'POST', SECRETS_LIST_URL)).toHaveLength(0);
    });

    it('should return to step 2 with the message when the name is taken', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi({
        [`POST ${SECRETS_LIST_URL}`]: {
          status: 409,
          body: errorBody(
            'ResourceExistsException',
            'The operation failed because the secret prod/orders already exists.',
          ),
        },
      });
      renderApp(STORE_PATH);
      await enterCredentials(user);
      await clickNext(user);

      // Act
      await nameAndStore(user);

      // Assert
      expect(
        await screen.findByText(
          'The operation failed because the secret prod/orders already exists.',
        ),
      ).toBeVisible();
      expect(screen.getByLabelText('Secret name')).toHaveValue(SECRET_NAME);
    });

    it('should stay on Review with an error flash when the store fails otherwise', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi({
        [`POST ${SECRETS_LIST_URL}`]: {
          status: 400,
          body: errorBody(
            'InvalidParameterException',
            'The operation failed because of an invalid KMS key',
          ),
        },
      });
      renderApp(STORE_PATH);
      await enterCredentials(user);
      await clickNext(user);

      // Act
      await nameAndStore(user);

      // Assert
      expect(await screen.findByText('Failed to store secret')).toBeInTheDocument();
      expect(screen.getByText('The operation failed because of an invalid KMS key')).toBeVisible();
      expect(screen.getByRole('button', { name: 'Store' })).toBeVisible();
    });
  });

  describe('when the policy editor is still open', () => {
    async function openPolicyEditor(user: UserEvent): Promise<void> {
      renderApp(STORE_PATH);
      await chooseSecretType(user, 'Other type of secret');
      await user.type(screen.getByLabelText('Secret key 1'), 'apiKey');
      await clickNext(user);
      await user.type(await screen.findByLabelText('Secret name'), SECRET_NAME);
      await user.click(screen.getByRole('button', { name: 'Edit permissions' }));
    }

    it('should stay on the step until the policy is saved, and store it then', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [`POST ${POLICY_VALIDATE_URL}`]: { body: { validation: { valid: true, errors: [] } } },
        [`PUT ${secretApiUrl(SECRET_NAME, '/policy')}`]: { status: 204 },
      });
      await openPolicyEditor(user);
      fireEvent.change(screen.getByLabelText('Resource policy'), { target: { value: POLICY } });

      // Act
      await clickNext(user);

      // Assert
      expect(screen.getByText('The resource policy is not saved')).toBeInTheDocument();
      expect(screen.getByLabelText('Resource policy')).toHaveValue(POLICY);

      // Act
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await screen.findByRole('button', { name: 'Remove' });
      await clickNext(user);
      await screen.findByRole('checkbox', { name: 'Automatic rotation' });
      await clickNext(user);
      await user.click(await screen.findByRole('button', { name: 'Store' }));

      // Assert
      await screen.findByText(`Secret ${SECRET_NAME} stored.`);
      expect(getRequestBodies(fetchMock, 'PUT', secretApiUrl(SECRET_NAME, '/policy'))).toEqual([
        { policy: POLICY },
      ]);
    });

    it('should stay on the step while a row of the statement form is not complete', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi({
        [`POST ${POLICY_VALIDATE_URL}`]: { body: { validation: { valid: true, errors: [] } } },
        [POLICY_ACTIONS_URL]: { body: { services: [] } },
      });
      await openPolicyEditor(user);
      fireEvent.change(screen.getByLabelText('Resource policy'), { target: { value: POLICY } });
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await user.click(await screen.findByRole('button', { name: 'Edit permissions' }));
      await user.click(screen.getByRole('button', { name: /^Select a statement/ }));
      await user.click(await screen.findByRole('option', { name: 'Statement 1' }));
      // The text of the policy stays the saved one: only the form has this row
      await user.click(await screen.findByRole('button', { name: 'Add condition' }));

      // Act
      await clickNext(user);

      // Assert
      expect(screen.getByText('The resource policy is not saved')).toBeInTheDocument();
      expect(screen.getByLabelText('Secret name')).toBeInTheDocument();
    });

    it('should keep the typed policy on the way back to the first step', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi();
      await openPolicyEditor(user);
      fireEvent.change(screen.getByLabelText('Resource policy'), { target: { value: POLICY } });

      // Act
      await user.click(screen.getByRole('button', { name: 'Previous' }));
      await clickNext(user);

      // Assert
      expect(await screen.findByLabelText('Resource policy')).toHaveValue(POLICY);
    });

    it('should go on when nothing was changed in it', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi();
      await openPolicyEditor(user);

      // Act
      await clickNext(user);

      // Assert
      expect(
        await screen.findByRole('checkbox', { name: 'Automatic rotation' }),
      ).toBeInTheDocument();
    });
  });

  it('should open the Regions again when one of them is not complete', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWizardApi();
    renderApp(STORE_PATH);
    await chooseSecretType(user, 'Other type of secret');
    await user.type(screen.getByLabelText('Secret key 1'), 'apiKey');
    await clickNext(user);
    await user.type(await screen.findByLabelText('Secret name'), SECRET_NAME);
    const section = screen.getByRole('button', { name: /^Replicate secret/ });
    await user.click(section);
    await user.click(screen.getByRole('button', { name: 'Add Region' }));
    await user.click(section);
    expect(section).toHaveAttribute('aria-expanded', 'false');

    // Act
    await clickNext(user);

    // Assert
    expect(screen.getByText('Region needs to be selected')).toBeInTheDocument();
    expect(section).toHaveAttribute('aria-expanded', 'true');

    // The correction must not close the section below the cursor
    await user.click(screen.getByRole('button', { name: /AWS Region/ }));
    await user.click(await screen.findByRole('option', { name: /eu-west-1/ }));

    expect(screen.queryByText('Region needs to be selected')).toBeNull();
    expect(section).toHaveAttribute('aria-expanded', 'true');
  });

  describe('when a resource policy and rotation are set', () => {
    async function fillPolicyAndRotation(user: UserEvent): Promise<void> {
      await chooseSecretType(user, 'Other type of secret');
      await user.type(screen.getByLabelText('Secret key 1'), 'apiKey');
      await clickNext(user);
      await user.type(await screen.findByLabelText('Secret name'), SECRET_NAME);
      await user.click(screen.getByRole('button', { name: 'Edit permissions' }));
      fireEvent.change(screen.getByLabelText('Resource policy'), { target: { value: POLICY } });
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await screen.findByRole('button', { name: 'Remove' });
      await clickNext(user);
      await user.click(await screen.findByRole('checkbox', { name: 'Automatic rotation' }));
      await user.clear(screen.getByLabelText('Every N hours'));
      await user.type(screen.getByLabelText('Every N hours'), '6');
      await user.click(screen.getByRole('button', { name: /^Lambda rotation function/ }));
      await user.click(await screen.findByRole('option', { name: ROTATION_FUNCTION.functionName }));
      await clickNext(user);
    }

    it('should save the policy and configure rotation after the create', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [`POST ${POLICY_VALIDATE_URL}`]: { body: { validation: { valid: true, errors: [] } } },
        [`PUT ${secretApiUrl(SECRET_NAME, '/policy')}`]: { status: 204 },
        [`PUT ${secretApiUrl(SECRET_NAME, '/rotation')}`]: { status: 204 },
      });
      renderApp(STORE_PATH);
      await fillPolicyAndRotation(user);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Store' }));

      // Assert
      expect(await screen.findByText(`Secret ${SECRET_NAME} stored.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', secretApiUrl(SECRET_NAME, '/policy'))).toEqual([
        { policy: POLICY },
      ]);
      expect(getRequestBodies(fetchMock, 'PUT', secretApiUrl(SECRET_NAME, '/rotation'))).toEqual([
        {
          lambdaArn: ROTATION_FUNCTION.functionArn,
          rules: { scheduleExpression: 'rate(6 hours)' },
          rotateImmediately: true,
        },
      ]);
      expect(screen.queryByText(/The secret was stored, but/)).not.toBeInTheDocument();
    });

    it('should name the part that failed when the policy or rotation is refused', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi({
        [`POST ${POLICY_VALIDATE_URL}`]: { body: { validation: { valid: true, errors: [] } } },
        [`PUT ${secretApiUrl(SECRET_NAME, '/policy')}`]: {
          status: 400,
          body: errorBody('PublicPolicyException', 'The resource policy grants public access.'),
        },
        [`PUT ${secretApiUrl(SECRET_NAME, '/rotation')}`]: {
          status: 400,
          body: errorBody('AccessDeniedException', 'Secrets Manager cannot invoke the function.'),
        },
      });
      renderApp(STORE_PATH);
      await fillPolicyAndRotation(user);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Store' }));

      // Assert
      expect(await screen.findByText(`Secret ${SECRET_NAME} stored.`)).toBeInTheDocument();
      expect(
        screen.getByText(
          'The secret was stored, but its resource policy was not saved: The resource policy grants public access.',
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          'The secret was stored, but its rotation was not configured: Secrets Manager cannot invoke the function.',
        ),
      ).toBeInTheDocument();
    });

    it('should show every choice on the Review step', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi({
        [`POST ${POLICY_VALIDATE_URL}`]: { body: { validation: { valid: true, errors: [] } } },
      });
      renderApp(STORE_PATH);
      await chooseSecretType(user, 'Other type of secret');
      await user.type(screen.getByLabelText('Secret key 1'), 'apiKey');
      await user.click(screen.getByRole('button', { name: /^Encryption key/ }));
      await user.click(await screen.findByRole('option', { name: /lc-app/ }));
      await clickNext(user);
      await user.type(await screen.findByLabelText('Secret name'), SECRET_NAME);
      await user.type(screen.getByLabelText('Description'), 'Orders API key');
      await user.click(screen.getByRole('button', { name: 'Add' }));
      await user.type(screen.getByPlaceholderText('Enter key'), 'team');
      await user.type(screen.getByPlaceholderText('Enter value'), 'payments');
      await clickNext(user);
      await screen.findByRole('checkbox', { name: 'Automatic rotation' });

      // Act
      await clickNext(user);

      // Assert
      const secretType = within(await findContainer('Secret type'));
      expect(secretType.getByText('Other type of secret')).toBeInTheDocument();
      expect(secretType.getByText('lc-app')).toBeInTheDocument();
      const configuration = within(findContainerNow('Secret configuration'));
      expect(configuration.getByText(SECRET_NAME)).toBeInTheDocument();
      expect(configuration.getByText('Orders API key')).toBeInTheDocument();
      expect(configuration.getByText('team = payments')).toBeInTheDocument();
      expect(configuration.getByText('Disabled')).toBeInTheDocument();
      const schedule = within(findContainerNow('Rotation schedule'));
      expect(schedule.getByText('Disabled')).toBeInTheDocument();
      const rotationFunction = within(findContainerNow('Rotation function'));
      expect(rotationFunction.getAllByText('-')).toHaveLength(2);
    });
  });
});

async function findContainer(title: string): Promise<HTMLElement> {
  await screen.findByRole('heading', { level: 2, name: title });
  return findContainerNow(title);
}

function findContainerNow(title: string): HTMLElement {
  const heading = screen.getByRole('heading', { level: 2, name: title });
  const container = heading.closest<HTMLElement>(`[data-testid="${REVIEW_CONTAINER_TEST_ID}"]`);
  if (!container) throw new Error(`No container titled ${title}`);
  return container;
}
