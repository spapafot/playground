import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { stateMachineSummary } from '../../stepfunctions/stepfunctions-test-data';
import {
  ACCOUNT_ID,
  createFunctionDetail,
  functionApiUrl,
  functionPageRoutes,
} from '../lambda-test-data';
import type { FunctionDetail } from '../lambda-types';

const FUNCTION_NAME = 'orders-api';
const BASE_PATH = `/lambda/functions/${FUNCTION_NAME}`;
const CONFIGURATION_URL = functionApiUrl(FUNCTION_NAME, '/configuration');
const TAGS_URL = functionApiUrl(FUNCTION_NAME, '/tags');
const ACCESS_POINT_ARN = `arn:aws:elasticfilesystem:us-east-1:${ACCOUNT_ID}:access-point/fsap-0123456789abcdef0`;
const VPC = { vpcId: 'vpc-1', subnetIds: ['subnet-1'], securityGroupIds: ['sg-1'] };

function apiRoutes(overrides: Partial<FunctionDetail> = {}) {
  const functionDetail = createFunctionDetail(FUNCTION_NAME, overrides);
  return {
    ...functionPageRoutes(functionDetail),
    [`PATCH ${CONFIGURATION_URL}`]: { body: { function: functionDetail } },
    [`PUT ${CONFIGURATION_URL}`]: { body: { function: functionDetail } },
    [TAGS_URL]: { body: { tags: { team: 'orders' } } },
    '/api/ec2/network/vpcs': {
      body: {
        vpcs: [{ vpcId: 'vpc-1', name: 'main', cidrBlock: '10.0.0.0/16', isDefault: false }],
      },
    },
    '/api/ec2/network/subnets': {
      body: {
        subnets: [
          {
            subnetId: 'subnet-1',
            name: 'private',
            vpcId: 'vpc-1',
            availabilityZone: 'us-east-1a',
            cidrBlock: '10.0.1.0/24',
          },
          {
            subnetId: 'subnet-2',
            name: null,
            vpcId: 'vpc-2',
            availabilityZone: 'us-east-1a',
            cidrBlock: '10.1.1.0/24',
          },
        ],
      },
    },
    '/api/ec2/network/security-groups': {
      body: { securityGroups: [{ groupId: 'sg-1', groupName: 'app', vpcId: 'vpc-1' }] },
    },
  };
}

function sentConfiguration(fetchMock: ReturnType<typeof mockApi>): unknown[] {
  return [
    ...getRequestBodies(fetchMock, 'PATCH', CONFIGURATION_URL),
    ...getRequestBodies(fetchMock, 'PUT', CONFIGURATION_URL),
  ];
}

const SUCCESS_TEXT = `Successfully updated the function ${FUNCTION_NAME}.`;

describe('VPC settings', () => {
  it('should list the subnets and security groups of the function', async () => {
    mockApi(apiRoutes({ vpc: VPC }));

    renderApp(`${BASE_PATH}?tab=configure&subtab=vpc`);

    expect(await screen.findByText('vpc-1')).toBeVisible();
    expect(screen.getByText('subnet-1')).toBeVisible();
    expect(screen.getByText('sg-1')).toBeVisible();
  });

  it('should ask for a subnet and a security group of the chosen VPC, then save them', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(apiRoutes());
    renderApp(`${BASE_PATH}/edit/vpc`);

    // Act
    await user.click(await screen.findByRole('button', { name: /^VPC/ }));
    await user.click(await screen.findByRole('option', { name: /vpc-1/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Choose at least one subnet.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /^Subnets/ }));
    expect(screen.queryByRole('option', { name: /subnet-2/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /subnet-1/ }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /^Security groups/ }));
    await user.click(await screen.findByRole('option', { name: /sg-1/ }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(sentConfiguration(fetchMock)).toEqual([
      { vpc: { subnetIds: ['subnet-1'], securityGroupIds: ['sg-1'] }, loaded: { vpc: null } },
    ]);
  });

  it('should leave the VPC when None is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(apiRoutes({ vpc: VPC }));
    renderApp(`${BASE_PATH}/edit/vpc`);

    // Act
    await user.click(await screen.findByRole('button', { name: /^VPC/ }));
    await user.click(await screen.findByRole('option', { name: 'None' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(sentConfiguration(fetchMock)).toEqual([{ vpc: null, loaded: { vpc: VPC } }]);
  });

  it('should keep the choice when the VPC changed elsewhere, then save it', async () => {
    // Arrange
    const user = userEvent.setup();
    const newVpc = { ...VPC, subnetIds: ['subnet-9'] };
    const stored = createFunctionDetail(FUNCTION_NAME, { vpc: VPC });
    const fetchMock = mockApi({
      ...apiRoutes(),
      ...changedElsewhere({
        read: functionApiUrl(FUNCTION_NAME),
        save: `PATCH ${CONFIGURATION_URL}`,
        before: { function: stored },
        after: { function: { ...stored, vpc: newVpc } },
        saved: { body: { function: stored } },
      }),
    });
    renderApp(`${BASE_PATH}/edit/vpc`);
    await user.click(await screen.findByRole('button', { name: /^VPC/ }));
    await user.click(await screen.findByRole('option', { name: 'None' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(
        'The VPC settings of the function changed since you opened this page',
      ),
    ).toBeVisible();
    expect(screen.getByText(/It now uses vpc-1, subnet-9, sg-1\./)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(sentConfiguration(fetchMock)).toEqual([
      { vpc: null, loaded: { vpc: VPC } },
      { vpc: null, loaded: { vpc: newVpc } },
    ]);
  });
});

describe('File system settings', () => {
  it('should refuse a mount path outside /mnt and save a valid one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(apiRoutes({ vpc: VPC, runtime: 'python3.13' }));
    renderApp(`${BASE_PATH}/edit/file-system`);

    // The page keeps the title of its crumb and tab, also when the function has no file system
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Edit file system' }),
    ).toBeVisible();

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Access point' }), ACCESS_POINT_ARN);
    const path = screen.getByRole('textbox', { name: 'Local mount path' });
    await user.type(path, '/data');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText(/Enter a path such as \/mnt\/data/)).toBeVisible();
    await user.clear(path);
    await user.type(path, '/mnt/data');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(sentConfiguration(fetchMock)).toEqual([
      {
        fileSystem: { arn: ACCESS_POINT_ARN, localMountPath: '/mnt/data' },
        loaded: { fileSystems: [] },
      },
    ]);
  });

  it('should move the mount path of an S3 Files access point', async () => {
    // Arrange
    const user = userEvent.setup();
    const arn = `arn:aws:s3files:us-east-1:${ACCOUNT_ID}:file-system/fs-0123456789abcdef0/access-point/fsap-0123456789abcdef0`;
    const fileSystems = [{ arn, localMountPath: '/mnt/data' }];
    const fetchMock = mockApi(apiRoutes({ vpc: VPC, fileSystems }));
    renderApp(`${BASE_PATH}/edit/file-system`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Local mount path' }), '2');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(sentConfiguration(fetchMock)).toEqual([
      { fileSystem: { arn, localMountPath: '/mnt/data2' }, loaded: { fileSystems } },
    ]);
  });

  it('should set an S3 Files access point and say that the emulator does not mount it', async () => {
    // Arrange
    const user = userEvent.setup();
    const root = `arn:aws:s3files:us-east-1:${ACCOUNT_ID}:file-system/fs-0123456789abcdef0`;
    const arn = `${root}/access-point/fsap-0123456789abcdef0`;
    const fetchMock = mockApi(apiRoutes({ vpc: VPC, runtime: 'python3.13' }));
    renderApp(`${BASE_PATH}/edit/file-system`);
    const accessPoint = await screen.findByRole('textbox', { name: 'Access point' });
    await user.type(screen.getByRole('textbox', { name: 'Local mount path' }), '/mnt/data');

    // Act
    await user.type(accessPoint, root);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Enter the ARN of an EFS or S3 Files access point.')).toBeVisible();
    await user.type(accessPoint, arn.slice(root.length));
    expect(screen.getByText(/keeps an S3 Files access point but does not mount it/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(sentConfiguration(fetchMock)).toEqual([
      { fileSystem: { arn, localMountPath: '/mnt/data' }, loaded: { fileSystems: [] } },
    ]);
  });

  it('should save an S3 Files access point again after another one was set elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const accessPoint = (id: string) =>
      `arn:aws:s3files:us-east-1:${ACCOUNT_ID}:file-system/fs-0123456789abcdef0/access-point/${id}`;
    const opened = [{ arn: accessPoint('fsap-0a'), localMountPath: '/mnt/data' }];
    const elsewhere = [{ arn: accessPoint('fsap-0b'), localMountPath: '/mnt/out' }];
    const withFileSystems = (fileSystems: typeof opened) =>
      createFunctionDetail(FUNCTION_NAME, { vpc: VPC, fileSystems });
    const fetchMock = mockApi({
      ...apiRoutes(),
      ...changedElsewhere({
        read: functionApiUrl(FUNCTION_NAME),
        save: `PATCH ${CONFIGURATION_URL}`,
        before: { function: withFileSystems(opened) },
        after: { function: withFileSystems(elsewhere) },
        saved: { body: { function: withFileSystems(opened) } },
      }),
    });
    renderApp(`${BASE_PATH}/edit/file-system`);
    await user.type(await screen.findByRole('textbox', { name: 'Local mount path' }), '2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/fsap-0b at \/mnt\/out/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    const fileSystem = { ...opened[0], localMountPath: '/mnt/data2' };
    expect(sentConfiguration(fetchMock)).toEqual([
      { fileSystem, loaded: { fileSystems: opened } },
      { fileSystem, loaded: { fileSystems: elsewhere } },
    ]);
  });

  it('should warn when the function has no VPC or runs Node.js', async () => {
    mockApi(apiRoutes());

    renderApp(`${BASE_PATH}/edit/file-system`);

    expect(await screen.findByText("The function isn't connected to a VPC")).toBeVisible();
    expect(screen.getByText(/mounts file systems for Python functions only/)).toBeVisible();
  });

  it('should remove the file system after a confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      apiRoutes({ fileSystems: [{ arn: ACCESS_POINT_ARN, localMountPath: '/mnt/data' }] }),
    );
    renderApp(`${BASE_PATH}?tab=configure&subtab=fileSystems`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove file system' });
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    // Assert
    expect(
      await screen.findByText('The file system was successfully removed.'),
    ).toBeInTheDocument();
    expect(sentConfiguration(fetchMock)).toEqual([
      {
        fileSystem: null,
        loaded: { fileSystems: [{ arn: ACCESS_POINT_ARN, localMountPath: '/mnt/data' }] },
      },
    ]);
  });
});

describe('Monitoring and operations tools', () => {
  it('should send log levels only for JSON logs', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(apiRoutes());
    renderApp(`${BASE_PATH}/edit/logging`);
    await screen.findByRole('radio', { name: 'JSON' });
    expect(screen.queryByText('System log level')).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('radio', { name: 'JSON' }));
    await user.click(screen.getByRole('button', { name: /Application log level/ }));
    await user.click(await screen.findByRole('option', { name: 'WARN' }));
    await user.click(screen.getByRole('radio', { name: 'Custom' }));
    await user.type(screen.getByRole('textbox', { name: 'Custom log group' }), '/orders/api');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(sentConfiguration(fetchMock)).toEqual([
      {
        logging: {
          logFormat: 'JSON',
          applicationLogLevel: 'WARN',
          systemLogLevel: 'INFO',
          logGroup: '/orders/api',
        },
        loaded: { logFormat: 'Text' },
      },
    ]);
  });

  it('should save a log level with the format after text logs were chosen elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const opened = createFunctionDetail(FUNCTION_NAME, {
      logFormat: 'JSON',
      applicationLogLevel: 'WARN',
      systemLogLevel: 'DEBUG',
    });
    const fetchMock = mockApi({
      ...apiRoutes(),
      ...changedElsewhere({
        read: functionApiUrl(FUNCTION_NAME),
        save: `PATCH ${CONFIGURATION_URL}`,
        before: { function: opened },
        after: { function: createFunctionDetail(FUNCTION_NAME, { logFormat: 'Text' }) },
        saved: { body: { function: opened } },
      }),
    });
    renderApp(`${BASE_PATH}/edit/logging`);
    await user.click(await screen.findByRole('button', { name: /Application log level/ }));
    await user.click(await screen.findByRole('option', { name: 'ERROR' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/The log format is Text now/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(sentConfiguration(fetchMock)).toEqual([
      { logging: { applicationLogLevel: 'ERROR' }, loaded: { logFormat: 'JSON' } },
      {
        logging: { logFormat: 'JSON', applicationLogLevel: 'ERROR', systemLogLevel: 'DEBUG' },
        loaded: { logFormat: 'Text' },
      },
    ]);
  });

  it('should send only the changed logging field', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      apiRoutes({ logFormat: 'JSON', applicationLogLevel: 'WARN', systemLogLevel: 'DEBUG' }),
    );
    renderApp(`${BASE_PATH}/edit/logging`);

    // Act
    await user.click(await screen.findByRole('button', { name: /Application log level/ }));
    await user.click(await screen.findByRole('option', { name: 'ERROR' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(sentConfiguration(fetchMock)).toEqual([
      { logging: { applicationLogLevel: 'ERROR' }, loaded: { logFormat: 'JSON' } },
    ]);
  });

  it('should turn on service traces', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(apiRoutes());
    renderApp(`${BASE_PATH}/edit/monitoring-tools`);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: /Lambda service traces/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(sentConfiguration(fetchMock)).toEqual([{ tracingMode: 'Active' }]);
  });
});

describe('Tags', () => {
  it('should list the tags and save the full set', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...apiRoutes(), [`PUT ${TAGS_URL}`]: { status: 204 } });
    renderApp(`${BASE_PATH}?tab=configure&subtab=tags`);
    expect(await screen.findByText('orders')).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Manage tags' }));
    await user.click(await screen.findByRole('button', { name: 'Add new tag' }));
    const keys = screen.getAllByRole('textbox', { name: /key/i });
    const values = screen.getAllByRole('textbox', { name: /value/i });
    await user.type(keys[1]!, 'stage');
    await user.type(values[1]!, 'test');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_URL)).toEqual([
      { tags: { team: 'orders', stage: 'test' }, loaded: { team: 'orders' } },
    ]);
  });

  it('should show the tags of AWS for reading and save the others', async () => {
    // Arrange
    const user = userEvent.setup();
    const awsTag = { 'aws:cloudformation:stack-name': 'shop' };
    const fetchMock = mockApi({
      ...apiRoutes(),
      [TAGS_URL]: { body: { tags: { ...awsTag, team: 'orders' } } },
      [`PUT ${TAGS_URL}`]: { status: 204 },
    });
    renderApp(`${BASE_PATH}?tab=configure&subtab=tags`);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    expect(await screen.findByText('aws:cloudformation:stack-name')).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: /Remove/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_URL)).toEqual([
      { tags: {}, loaded: { team: 'orders' } },
    ]);
  });

  it('should refuse a tag key that starts with aws: before sending it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...apiRoutes(), [`PUT ${TAGS_URL}`]: { status: 204 } });
    renderApp(`${BASE_PATH}?tab=configure&subtab=tags`);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    await user.click(await screen.findByRole('button', { name: 'Add new tag' }));

    // Act
    await user.type(screen.getAllByRole('textbox', { name: /key/i })[1]!, 'AWS:reserved');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Tag keys can\'t start with "aws:".')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_URL)).toHaveLength(0);
  });
});

describe('StateMachinesSection', () => {
  const STATE_MACHINES_URL = `/api/stepfunctions/state-machines?functionName=${FUNCTION_NAME}`;

  it('should list the state machines that call the function', async () => {
    mockApi({
      ...apiRoutes(),
      [STATE_MACHINES_URL]: {
        body: { stateMachines: [stateMachineSummary('checkout')], unreadableNames: [] },
      },
    });

    renderApp(`${BASE_PATH}?tab=configure&subtab=stateMachines`);

    expect(await screen.findByRole('link', { name: 'checkout' })).toHaveAttribute(
      'href',
      '/stepfunctions/state-machines/checkout',
    );
    expect(screen.getByRole('link', { name: 'Create state machine' })).toHaveAttribute(
      'href',
      '/stepfunctions/create-state-machine',
    );
  });

  it('should name the state machines that could not be checked', async () => {
    mockApi({
      ...apiRoutes(),
      [STATE_MACHINES_URL]: {
        body: { stateMachines: [stateMachineSummary('checkout')], unreadableNames: ['locked'] },
      },
    });

    renderApp(`${BASE_PATH}?tab=configure&subtab=stateMachines`);

    expect(await screen.findByText('Not every state machine could be checked')).toBeVisible();
    expect(screen.getByText(/KMS key that can't be used: locked\./)).toBeVisible();
    expect(screen.getByRole('link', { name: 'checkout' })).toBeVisible();
  });

  it('should say that no state machine calls the function', async () => {
    mockApi({
      ...apiRoutes(),
      [STATE_MACHINES_URL]: { body: { stateMachines: [], unreadableNames: [] } },
    });

    renderApp(`${BASE_PATH}?tab=configure&subtab=stateMachines`);

    expect(await screen.findByText('No state machine calls this function.')).toBeVisible();
  });
});

describe('Environment variable encryption', () => {
  it('should send the ARN of the customer managed key', async () => {
    // Arrange
    const user = userEvent.setup();
    const keyArn = `arn:aws:kms:us-east-1:${ACCOUNT_ID}:key/0f5b3c1e`;
    const fetchMock = mockApi({ ...apiRoutes(), '/api/kms/keys': { body: { keys: [] } } });
    renderApp(`${BASE_PATH}/edit/environment-variables`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Encryption configuration' }));
    await user.click(screen.getByRole('radio', { name: 'Use a customer managed key' }));
    await user.type(screen.getByRole('combobox', { name: /Customer managed key/ }), keyArn);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(sentConfiguration(fetchMock)).toEqual([{ kmsKeyArn: keyArn }]);
  });
});

describe('SnapStart', () => {
  it('should be offered for Python 3.12 and later only', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(apiRoutes({ runtime: 'python3.13' }));
    renderApp(`${BASE_PATH}/edit/basic-settings`);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Published versions' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(SUCCESS_TEXT)).toBeVisible();
    expect(sentConfiguration(fetchMock)).toMatchObject([{ snapStart: 'PublishedVersions' }]);
  });

  it('should be hidden for Node.js', async () => {
    mockApi(apiRoutes());

    renderApp(`${BASE_PATH}/edit/basic-settings`);

    expect(await screen.findByRole('spinbutton', { name: 'Memory' })).toBeVisible();
    expect(screen.queryByRole('radio', { name: 'Published versions' })).not.toBeInTheDocument();
  });
});
