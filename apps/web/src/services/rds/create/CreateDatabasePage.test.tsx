import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  dbCluster,
  dbInstance,
  pickerRoutes,
  RDS,
  SECRET_ARN,
  SECURITY_GROUP_ID,
} from './create-test-data';
import type { CreateClusterRequest, CreateInstanceRequest } from './create-types';

const CREATE_PATH = '/rds/databases/create';
const GENERATED_PASSWORD_LENGTH = 16;

type User = ReturnType<typeof userEvent.setup>;

async function waitForForm() {
  await screen.findByRole('heading', { level: 1, name: 'Create database' });
  // The default version and class arrive with the catalog
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /^Engine version/ })).toHaveTextContent(
      /PostgreSQL 18\.3|Aurora PostgreSQL/,
    ),
  );
}

async function chooseDevTest(user: User) {
  await user.click(screen.getByRole('radio', { name: /^Dev\/Test/ }));
}

describe('CreateDatabasePage', () => {
  it('should start on PostgreSQL Production with the console defaults', async () => {
    // Arrange
    mockApi(pickerRoutes());

    // Act
    renderApp(CREATE_PATH);
    await waitForForm();

    // Assert
    expect(screen.getByRole('radio', { name: 'PostgreSQL' })).toBeChecked();
    expect(screen.getByRole('radio', { name: /^Full configuration/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /^Production/ })).toBeChecked();
    expect(
      screen.getByRole('radio', { name: /^Multi-AZ DB instance deployment \(2 instances\)/ }),
    ).toBeChecked();
    expect(screen.queryByRole('radio', { name: /Oracle/ })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'DB instance identifier' })).toHaveValue(
      'database-1',
    );
    expect(screen.getByRole('textbox', { name: 'Master username' })).toHaveValue('postgres');
    expect(
      screen.getByRole('radio', { name: /^Managed in AWS Secrets Manager - most secure/ }),
    ).toBeChecked();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Instance type/ })).toHaveTextContent(
        'db.m5d.large',
      ),
    );
    expect(
      await screen.findByText('Allocated storage value must be 100 GiB to 65,536 GiB'),
    ).toBeInTheDocument();
  });

  it('should refuse a bad identifier and a short password without calling the API', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(pickerRoutes());
    renderApp(CREATE_PATH);
    await waitForForm();
    const identifier = screen.getByRole('textbox', { name: 'DB instance identifier' });
    await user.clear(identifier);
    await user.type(identifier, 'bad--name');
    await user.click(screen.getByRole('radio', { name: /^Self managed/ }));
    await user.type(screen.getByLabelText('Master password'), 'short');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create database' }));

    // Assert
    expect(
      await screen.findByText(/Must be 1 to 63 letters, digits or hyphens/),
    ).toBeInTheDocument();
    expect(screen.getByText('Must be at least 8 printable ASCII characters.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${RDS}/db-instances`)).toHaveLength(0);
  });

  it('should drop the error of a missing class when the list of classes arrives', async () => {
    // Arrange
    const user = userEvent.setup();
    const routes = pickerRoutes();
    const classesPath = Object.keys(routes).find((path) =>
      path.includes('orderable-instance-classes?engine=postgres&'),
    );
    let sendClasses: () => void = () => {};
    const isSent = new Promise<void>((resolve) => {
      sendClasses = resolve;
    });
    const fetchMock = mockApi({
      ...routes,
      [classesPath ?? '']: async () => {
        await isSent;
        return routes[classesPath ?? ''] ?? {};
      },
    });
    renderApp(CREATE_PATH);
    await waitForForm();
    await user.click(screen.getByRole('button', { name: 'Create database' }));
    expect(await screen.findByText('Choose a DB instance class.')).toBeVisible();

    // Act
    sendClasses();

    // Assert
    expect(await screen.findByRole('button', { name: /^Instance type db\./ })).toBeVisible();
    expect(screen.queryByText('Choose a DB instance class.')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${RDS}/db-instances`)).toHaveLength(0);
  });

  it('should create an instance with a generated password and show it in the connection details', async () => {
    // Arrange
    const user = userEvent.setup();
    const id = 'lc-rds-create-pg';
    const fetchMock = mockApi({
      ...pickerRoutes(),
      [`POST ${RDS}/db-instances`]: { status: 201, body: { instance: dbInstance({ id }) } },
      [`${RDS}/db-instances/${id}`]: { body: { instance: dbInstance({ id }) } },
    });
    renderApp(CREATE_PATH);
    await waitForForm();
    await chooseDevTest(user);
    const identifier = screen.getByRole('textbox', { name: 'DB instance identifier' });
    await user.clear(identifier);
    await user.type(identifier, id);
    await user.click(screen.getByRole('radio', { name: /^Self managed/ }));
    await user.click(screen.getByRole('checkbox', { name: 'Auto generate password' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Instance type/ })).toHaveTextContent(
        'db.t4g.micro',
      ),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create database' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', `${RDS}/db-instances`)).toHaveLength(1),
    );
    const [body] = getRequestBodies(fetchMock, 'POST', `${RDS}/db-instances`) as [
      CreateInstanceRequest,
    ];
    expect(body).toMatchObject({
      id,
      engine: 'postgres',
      engineVersion: '18.3',
      instanceClass: 'db.t4g.micro',
      multiAZ: false,
      storageType: 'gp3',
      allocatedStorage: 20,
      manageMasterPassword: false,
      publiclyAccessible: false,
      vpcSecurityGroupIds: [SECURITY_GROUP_ID],
      subnetGroupName: 'default',
      storageEncrypted: true,
      deletionProtection: false,
      monitoring: { databaseInsightsMode: 'standard', performanceInsights: false },
    });
    expect(body.masterPassword).toMatch(new RegExp(`^[A-Za-z0-9]{${GENERATED_PASSWORD_LENGTH}}$`));

    await user.click(await screen.findByRole('button', { name: 'View connection details' }));
    const modal = await screen.findByRole('dialog', {
      name: `Connection details to your database ${id}`,
    });
    await user.click(within(modal).getByRole('checkbox', { name: 'Show password' }));
    expect(within(modal).getByText(body.masterPassword ?? '')).toBeInTheDocument();
    expect(await within(modal).findByText('127.0.0.1')).toBeInTheDocument();
    expect(within(modal).getByText('9300')).toBeInTheDocument();
  });

  it('should create an Aurora Serverless v2 cluster with the Data API and show its secret', async () => {
    // Arrange
    const user = userEvent.setup();
    const id = 'lc-rds-create-apg';
    const cluster = dbCluster({
      id,
      masterUserSecret: { arn: SECRET_ARN, status: 'active', kmsKeyId: null },
    });
    const fetchMock = mockApi({
      ...pickerRoutes(),
      [`POST ${RDS}/db-clusters`]: { status: 201, body: { cluster, instances: [] } },
      [`${RDS}/db-clusters/${id}`]: { body: { cluster } },
    });
    renderApp(CREATE_PATH);
    await waitForForm();
    await user.click(screen.getByRole('radio', { name: 'Aurora (PostgreSQL Compatible)' }));
    await chooseDevTest(user);
    await user.click(screen.getByRole('radio', { name: /^Aurora serverless/ }));
    const identifier = await screen.findByRole('textbox', { name: 'DB cluster identifier' });
    await user.clear(identifier);
    await user.type(identifier, id);
    await user.click(screen.getByRole('checkbox', { name: /Enable the RDS Data API/ }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Engine version/ })).toHaveTextContent(
        'Aurora PostgreSQL (Compatible with PostgreSQL 17.9)',
      ),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create database' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', `${RDS}/db-clusters`)).toHaveLength(1),
    );
    const [body] = getRequestBodies(fetchMock, 'POST', `${RDS}/db-clusters`) as [
      CreateClusterRequest,
    ];
    expect(body).toMatchObject({
      id,
      engine: 'aurora-postgresql',
      engineVersion: '17.9',
      manageMasterPassword: true,
      enableHttpEndpoint: true,
      serverlessV2Scaling: { minCapacity: 0.5, maxCapacity: 16 },
      writer: { instanceClass: 'db.serverless', publiclyAccessible: false },
      createReplica: false,
      storageType: 'aurora',
      storageEncrypted: true,
    });
    expect(body.masterPassword).toBeUndefined();

    await user.click(await screen.findByRole('button', { name: 'View connection details' }));
    const modal = await screen.findByRole('dialog');
    expect(await within(modal).findByText(SECRET_ARN)).toBeInTheDocument();
    expect(within(modal).getByText('9301')).toBeInTheDocument();
  });

  it('should send the Easy create defaults with the chosen size', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...pickerRoutes(),
      [`POST ${RDS}/db-instances`]: {
        status: 201,
        body: { instance: dbInstance({ id: 'database-1' }) },
      },
      [`${RDS}/db-instances/database-1`]: { body: { instance: dbInstance({ id: 'database-1' }) } },
    });
    renderApp(CREATE_PATH);
    await waitForForm();
    await user.click(screen.getByRole('radio', { name: /^Easy create/ }));
    await user.click(screen.getByRole('radio', { name: /^Sandbox/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create database' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', `${RDS}/db-instances`)).toHaveLength(1),
    );
    expect(getRequestBodies(fetchMock, 'POST', `${RDS}/db-instances`)[0]).toMatchObject({
      id: 'database-1',
      engineVersion: '18.3',
      instanceClass: 'db.t4g.micro',
      allocatedStorage: 20,
      storageType: 'gp3',
      multiAZ: false,
      manageMasterPassword: true,
      deletionProtection: false,
    });
  });
});
