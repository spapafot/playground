import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createProperties } from '../properties/properties-test-data';
import type {
  FileSystemAccessPoint,
  FileSystemAccessPointDetail,
  FileSystemDetail,
  MountTarget,
} from './file-systems-types';

const ID = 'fs-11111111111111111';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/files';
const FILE_SYSTEM: FileSystemDetail = {
  id: ID,
  arn: `arn:aws:s3files:us-east-1:000000000000:file-system/${ID}`,
  name: 'shared',
  bucketName: 'demo',
  prefix: 'data/',
  status: 'available',
  statusMessage: null,
  creationDate: '2026-12-01T10:00:00.000Z',
  roleArn: ROLE_ARN,
  kmsKeyId: null,
  policy: null,
  synchronization: null,
  tags: { Name: 'shared' },
};
const ACCESS_POINT: FileSystemAccessPoint = {
  id: 'fsap-1',
  arn: `${FILE_SYSTEM.arn}/access-point/fsap-1`,
  name: 'app',
  status: 'available',
  posixUser: { uid: 1000, gid: 1001, secondaryGids: [1002] },
  rootDirectory: { path: '/app' },
};
const MOUNT_TARGET: MountTarget = {
  id: 'fsmt-1',
  status: 'available',
  availabilityZoneId: 'use1-az1',
  vpcId: 'vpc-1',
  subnetId: 'subnet-a',
  ipAddress: '172.31.0.4',
  networkInterfaceId: 'eni-1',
  securityGroupIds: ['sg-1'],
};
const LIST_PATH = '/api/s3/file-systems';
const DETAIL_PATH = `${LIST_PATH}/${ID}`;
const ROLES_PATH = '/api/s3/files/service-roles';
const PROPERTIES_PATH = '/api/s3/buckets/demo/properties';
const NETWORK_ROUTES = {
  '/api/ec2/network/vpcs': {
    body: {
      vpcs: [
        { vpcId: 'vpc-1', name: null, cidrBlock: '172.31.0.0/16', isDefault: true, state: null },
      ],
    },
  },
  '/api/ec2/network/subnets': {
    body: {
      subnets: [
        subnet('subnet-a', 'use1-az1'),
        subnet('subnet-a2', 'use1-az1'),
        subnet('subnet-b', 'use1-az2'),
        { ...subnet('subnet-other', 'use1-az3'), vpcId: 'vpc-2' },
      ],
    },
  },
  '/api/ec2/network/subnets?vpcId=vpc-1': {
    body: { subnets: [subnet('subnet-a', 'use1-az1'), subnet('subnet-b', 'use1-az2')] },
  },
  '/api/ec2/network/security-groups?vpcId=vpc-1': {
    body: {
      securityGroups: [
        { groupId: 'sg-1', groupName: 'default', description: 'default', vpcId: 'vpc-1' },
        { groupId: 'sg-2', groupName: 'files', description: 'files', vpcId: 'vpc-1' },
      ],
    },
  },
};

function subnet(subnetId: string, availabilityZoneId: string) {
  return {
    subnetId,
    name: null,
    vpcId: 'vpc-1',
    availabilityZone: null,
    availabilityZoneId,
    cidrBlock: null,
    availableIpAddressCount: null,
    defaultForAz: false,
    mapPublicIpOnLaunch: false,
    state: 'available',
  };
}

describe('File systems tab of a bucket', () => {
  it('should say before Create file system that the bucket needs versioning', async () => {
    mockApi({
      '/api/s3/buckets/demo': {
        body: { bucket: { name: 'demo', creationDate: null, region: 'us-east-1' } },
      },
      [`${LIST_PATH}?bucketName=demo`]: { body: { fileSystems: [] } },
      [PROPERTIES_PATH]: {
        body: createProperties({
          versioning: { status: 'ok', value: { status: 'Disabled', mfaDelete: 'Disabled' } },
        }),
      },
    });

    renderApp('/s3/buckets/demo?tab=file-systems');

    expect(
      await screen.findByText('A file system needs a bucket with Bucket Versioning enabled.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enable Bucket Versioning' })).toBeInTheDocument();
  });
});

describe('Create file system', () => {
  it('should create a role and one mount target in each zone of the VPC', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...NETWORK_ROUTES,
      [PROPERTIES_PATH]: { body: createProperties() },
      [`POST ${ROLES_PATH}`]: {
        status: 201,
        body: { role: { name: 'files', arn: ROLE_ARN, servicePrincipals: [], createdAt: null } },
      },
      [`POST ${LIST_PATH}`]: {
        status: 201,
        body: { fileSystem: FILE_SYSTEM, warnings: ['No such subnet'] },
      },
      [DETAIL_PATH]: { body: { fileSystem: FILE_SYSTEM } },
    });
    renderApp('/s3/file-systems/create?bucket=demo');

    const source = await screen.findByRole('textbox', { name: 'S3 bucket or prefix' });
    expect(source).toHaveValue('s3://demo/');
    await user.type(source, 'data');
    await user.type(screen.getByRole('textbox', { name: /File system name/ }), 'shared');
    expect(await screen.findByText(/Creates 2 mount targets/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create file system' }));

    expect(await screen.findByText(`Successfully created file system "${ID}"`)).toBeInTheDocument();
    expect(screen.getByText('No such subnet')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_PATH)).toEqual([
      {
        bucketName: 'demo',
        prefix: 'data/',
        roleArn: ROLE_ARN,
        subnetIds: ['subnet-a', 'subnet-b'],
        tags: { Name: 'shared' },
      },
    ]);
  });

  it.each([
    { created: true, deletes: 1 },
    { created: false, deletes: 0 },
  ])(
    'should delete the new role when the create fails, if it made it ($created)',
    async ({ created, deletes }) => {
      const user = userEvent.setup();
      const deletePath = `${ROLES_PATH}/files`;
      const fetchMock = mockApi({
        ...NETWORK_ROUTES,
        [PROPERTIES_PATH]: { body: createProperties() },
        [`POST ${ROLES_PATH}`]: {
          status: 201,
          body: {
            role: { name: 'files', arn: ROLE_ARN, servicePrincipals: [], createdAt: null },
            created,
          },
        },
        [`POST ${LIST_PATH}`]: {
          status: 400,
          body: errorBody('ValidationException', 'The prefix is in use by another file system.'),
        },
        [`DELETE ${deletePath}`]: { status: 204 },
      });
      renderApp('/s3/file-systems/create?bucket=demo');
      await user.type(await screen.findByRole('textbox', { name: /File system name/ }), 'shared');
      await screen.findByText(/Creates 2 mount targets/);

      await user.click(screen.getByRole('button', { name: 'Create file system' }));

      expect(
        await screen.findByText('The prefix is in use by another file system.'),
      ).toBeInTheDocument();
      expect(
        fetchMock.mock.calls.filter(
          ([url, init]) => String(url).endsWith(deletePath) && init?.method === 'DELETE',
        ),
      ).toHaveLength(deletes);
    },
  );

  it('should say that the bucket needs versioning before it makes a role', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...NETWORK_ROUTES,
      [PROPERTIES_PATH]: {
        body: createProperties({
          versioning: { status: 'ok', value: { status: 'Disabled', mfaDelete: 'Disabled' } },
        }),
      },
    });
    renderApp('/s3/file-systems/create?bucket=demo');
    await screen.findByText(/Creates 2 mount targets/);

    await user.click(screen.getByRole('button', { name: 'Create file system' }));

    expect(
      await screen.findByText('Your bucket must have versioning enabled to create a file system.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ROLES_PATH)).toEqual([]);
  });

  it('should refuse a Name tag while the name field sets it', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...NETWORK_ROUTES,
      [PROPERTIES_PATH]: { body: createProperties() },
    });
    renderApp('/s3/file-systems/create?bucket=demo');
    await user.type(await screen.findByRole('textbox', { name: /File system name/ }), 'shared');
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByRole('textbox', { name: /Key/ }), 'Name');

    await user.click(screen.getByRole('button', { name: 'Create file system' }));

    expect(
      await screen.findByText(
        'The name above sets the Name tag. Remove this tag or clear the name.',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_PATH)).toEqual([]);
    expect(getRequestBodies(fetchMock, 'POST', ROLES_PATH)).toEqual([]);
  });

  it('should refuse text that is no S3 URI', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(NETWORK_ROUTES);
    renderApp('/s3/file-systems/create');

    await user.type(await screen.findByRole('textbox', { name: 'S3 bucket or prefix' }), 'demo');
    await user.click(screen.getByRole('button', { name: 'Create file system' }));

    expect(
      await screen.findByText('Enter an S3 URI, such as s3://bucket/prefix/.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ROLES_PATH)).toEqual([]);
  });
});

describe('File systems of a bucket', () => {
  it('should delete a file system after the confirmation', async () => {
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [LIST_PATH]: () => ({ body: { fileSystems: isDeleted ? [] : [FILE_SYSTEM] } }),
      [`DELETE ${DETAIL_PATH}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp('/s3/file-systems');

    await user.click(await screen.findByRole('radio', { name: `Select ${ID}` }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'confirm');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText(`Successfully deleted file system "${ID}"`)).toBeInTheDocument();
    expect(
      await screen.findByText("You don't have any file systems in this Region."),
    ).toBeInTheDocument();
  });
});

describe('File system page', () => {
  it('should show the source and the mount command', async () => {
    mockApi({ [DETAIL_PATH]: { body: { fileSystem: FILE_SYSTEM } } });

    renderApp(`/s3/file-systems/${ID}`);

    expect(await screen.findByRole('link', { name: 'demo' })).toBeInTheDocument();
    expect(screen.getByText('data/')).toBeInTheDocument();
    expect(screen.getByLabelText('Mount commands')).toHaveTextContent(
      `sudo mount -t s3files ${ID}:/ /mnt/s3files`,
    );
  });

  it('should say when the file system does not exist', async () => {
    mockApi({
      [DETAIL_PATH]: { status: 404, body: errorBody('ResourceNotFoundException', 'Not found') },
    });

    renderApp(`/s3/file-systems/${ID}`);

    expect(await screen.findByText('File system not found')).toBeInTheDocument();
  });

  it('should show the default synchronization rules and save changed ones', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [DETAIL_PATH]: { body: { fileSystem: FILE_SYSTEM } },
      [`PUT ${DETAIL_PATH}/synchronization`]: { status: 204 },
    });
    renderApp(`/s3/file-systems/${ID}?tab=synchronization`);

    expect(await screen.findByText('On first directory access')).toBeInTheDocument();
    expect(screen.getByText('128.0 KB')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('You can add up to 10 rules.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Add rule' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(await within(dialog).findByText(/Keep exactly one rule/)).toBeInTheDocument();
    const [, secondPrefix] = within(dialog).getAllByRole('textbox', { name: /Prefix/ });
    await user.type(secondPrefix!, 'logs/');
    const days = within(dialog).getByRole('spinbutton', { name: 'Days after last access' });
    await user.clear(days);
    await user.type(days, '7');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText('Successfully edited the synchronization rules.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${DETAIL_PATH}/synchronization`)).toEqual([
      {
        importRules: [
          { prefix: '', trigger: 'ON_DIRECTORY_FIRST_ACCESS', sizeLessThan: 131072 },
          { prefix: 'logs/', trigger: 'ON_FILE_ACCESS', sizeLessThan: 131072 },
        ],
        expirationDays: 7,
        loaded: null,
      },
    ]);
  });

  it('should create a mount target in the VPC of the others', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...NETWORK_ROUTES,
      [DETAIL_PATH]: { body: { fileSystem: FILE_SYSTEM } },
      [`${DETAIL_PATH}/mount-targets`]: { body: { mountTargets: [MOUNT_TARGET] } },
      [`POST ${DETAIL_PATH}/mount-targets`]: {
        status: 201,
        body: { mountTarget: { id: 'fsmt-2' } },
      },
    });
    renderApp(`/s3/file-systems/${ID}?tab=mount-targets`);

    expect(await screen.findByText('172.31.0.4')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create mount target' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Subnet ID/ }));
    await user.click(await screen.findByText('subnet-b'));
    await user.click(within(dialog).getByRole('button', { name: 'Create mount target' }));

    expect(
      await screen.findByText('Successfully created mount target "fsmt-2"'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${DETAIL_PATH}/mount-targets`)).toEqual([
      { subnetId: 'subnet-b' },
    ]);
  });

  it('should change the security groups of a mount target', async () => {
    const user = userEvent.setup();
    const groupsPath = `${DETAIL_PATH}/mount-targets/fsmt-1/security-groups`;
    const fetchMock = mockApi({
      ...NETWORK_ROUTES,
      [DETAIL_PATH]: { body: { fileSystem: FILE_SYSTEM } },
      [`${DETAIL_PATH}/mount-targets`]: { body: { mountTargets: [MOUNT_TARGET] } },
      [`PUT ${groupsPath}`]: { status: 204 },
    });
    renderApp(`/s3/file-systems/${ID}?tab=mount-targets`);

    await user.click(await screen.findByRole('radio', { name: 'Select fsmt-1' }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Security groups/ }));
    await user.click(await screen.findByRole('option', { name: /sg-2/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', groupsPath)).toEqual([
        { securityGroupIds: ['sg-1', 'sg-2'], loaded: ['sg-1'] },
      ]),
    );
  });
});

describe('File system access points', () => {
  it('should list them with their directory and user', async () => {
    mockApi({
      [DETAIL_PATH]: { body: { fileSystem: FILE_SYSTEM } },
      [`${DETAIL_PATH}/access-points`]: { body: { accessPoints: [ACCESS_POINT] } },
    });

    renderApp(`/s3/file-systems/${ID}?tab=access-points`);

    expect(await screen.findByText('/app')).toBeInTheDocument();
    expect(screen.getByText('1000:1001 (1002)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'fsap-1' })).toHaveAttribute(
      'href',
      `/s3/file-systems/${ID}/access-points/fsap-1`,
    );
  });

  it('should show the details that the list leaves out and change the tags', async () => {
    const user = userEvent.setup();
    const detail: FileSystemAccessPointDetail = {
      ...ACCESS_POINT,
      rootDirectory: { path: '/app', creation: { ownerUid: 0, ownerGid: 0, permissions: '750' } },
      fileSystemId: ID,
      ownerId: '000000000000',
      clientToken: 'token-1',
      tags: { Name: 'app' },
    };
    const path = `${DETAIL_PATH}/access-points/fsap-1`;
    const fetchMock = mockApi({
      [path]: { body: { accessPoint: detail } },
      [`PUT ${path}/tags`]: { status: 204 },
    });
    renderApp(`/s3/file-systems/${ID}/access-points/fsap-1`);

    expect(await screen.findByText('token-1')).toBeInTheDocument();
    expect(screen.getByText('750')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Add new tag' }));
    const keys = within(dialog).getAllByRole('textbox', { name: /Key/ });
    await user.type(keys.at(-1) as HTMLElement, 'team');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(getRequestBodies(fetchMock, 'PUT', `${path}/tags`)).toEqual([
        { tags: { Name: 'app', team: '' }, loaded: { Name: 'app' } },
      ]);
    });
  });

  it('should delete one from its page without loading it again', async () => {
    const user = userEvent.setup();
    const path = `${DETAIL_PATH}/access-points/fsap-1`;
    const detail: FileSystemAccessPointDetail = {
      ...ACCESS_POINT,
      rootDirectory: { path: '/app' },
      fileSystemId: ID,
      ownerId: '000000000000',
      clientToken: 'token-1',
      tags: {},
    };
    const fetchMock = mockApi({
      [path]: { body: { accessPoint: detail } },
      [`DELETE ${path}`]: { status: 204 },
      [DETAIL_PATH]: { body: { fileSystem: FILE_SYSTEM } },
      [`${DETAIL_PATH}/access-points`]: { body: { accessPoints: [] } },
    });
    renderApp(`/s3/file-systems/${ID}/access-points/fsap-1`);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'confirm');

    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(
      await screen.findByText('Successfully deleted access point "fsap-1"'),
    ).toBeInTheDocument();
    const detailReads = fetchMock.mock.calls.filter(
      ([url, init]) => String(url) === path && (init?.method ?? 'GET') === 'GET',
    );
    expect(detailReads).toHaveLength(1);
  });

  it('should create one with a user and a new root directory', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [DETAIL_PATH]: { body: { fileSystem: FILE_SYSTEM } },
      [`${DETAIL_PATH}/access-points`]: { body: { accessPoints: [] } },
      [`POST ${DETAIL_PATH}/access-points`]: {
        status: 201,
        body: { accessPoint: { id: 'fsap-2' } },
      },
    });
    renderApp(`/s3/file-systems/${ID}/access-points/create`);

    await user.type(await screen.findByRole('textbox', { name: /^Name/ }), 'app');
    await user.type(screen.getByRole('textbox', { name: /Root directory path/ }), '/app');
    await user.click(screen.getByRole('checkbox', { name: 'Enforce a POSIX user' }));
    await user.click(screen.getByRole('button', { name: 'Create access point' }));
    expect(await screen.findAllByText('Enter a whole number from 0 to 4294967295.')).toHaveLength(
      2,
    );
    await user.type(screen.getByRole('spinbutton', { name: 'User ID' }), '1000');
    await user.type(screen.getByRole('spinbutton', { name: 'Group ID' }), '1001');
    await user.type(screen.getByRole('textbox', { name: /Secondary group IDs/ }), '1002, 1003');
    await user.click(screen.getByRole('checkbox', { name: 'Create the root directory' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Owner user ID' }), '0');
    await user.type(screen.getByRole('spinbutton', { name: 'Owner group ID' }), '0');
    await user.click(screen.getByRole('button', { name: 'Create access point' }));

    expect(
      await screen.findByText('Successfully created access point "fsap-2"'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${DETAIL_PATH}/access-points`)).toEqual([
      {
        posixUser: { uid: 1000, gid: 1001, secondaryGids: [1002, 1003] },
        rootDirectory: {
          path: '/app',
          creation: { ownerUid: 0, ownerGid: 0, permissions: '755' },
        },
        tags: { Name: 'app' },
      },
    ]);
  });
});
