import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, expectErrorInDialog, mockApi, renderApp } from '../../../../test/test-utils';
import { group, groupApiPath, GROUPS_PATH } from '../../auto-scaling-groups/asg-test-data';
import { ec2Paths } from '../../ec2-paths';
import { createElasticIp } from '../../elastic-ips/elastic-ips-test-data';
import {
  createAttachment,
  createNetworkInterface,
} from '../../network-interfaces/network-interfaces-test-data';
import { attachment, volume, VOLUME_ID } from '../../volumes/ebs-test-data';
import {
  createInstanceDetail,
  createInstanceType,
  INSTANCE_ID,
  instancesApiUrls,
  instanceTypesBody,
} from '../instances-test-data';
import type { InstanceDetail } from '../instances-types';

type Dialog = ReturnType<typeof within>;

const MESSAGE = 'The instance is not in a state for this change.';
const REFUSED = { status: 400, body: errorBody('IncorrectInstanceState', MESSAGE) };
const STOPPED: Partial<InstanceDetail> = { state: 'stopped', statusChecks: null };
const VPC_ID = 'vpc-00000000000000001';
const PRIMARY_ENI_ID = 'eni-0000000000000000a';
const SECOND_ENI_ID = 'eni-0000000000000000b';
const FREE_ENI_ID = 'eni-0000000000000000c';
const FREE_ADDRESS_ID = 'eipalloc-0000000000000000a';
const USED_ADDRESS_ID = 'eipalloc-0000000000000000b';
const PROFILE_ARN = 'arn:aws:iam::000000000000:instance-profile/web';
const ENI_API = '/api/ec2/network-interfaces';
const ADDRESSES_API = '/api/ec2/elastic-ips';

function mockInstance(
  instance: Partial<InstanceDetail>,
  extraRoutes: Parameters<typeof mockApi>[0],
) {
  mockApi({
    [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail(instance) } },
    [`GET ${instancesApiUrls.setting(INSTANCE_ID, 'user-data')}`]: {
      body: { userData: 'echo one', isBinary: false },
    },
    [instancesApiUrls.instanceProfiles]: {
      body: {
        instanceProfiles: [{ arn: PROFILE_ARN, instanceProfileName: 'web', roleNames: ['web'] }],
      },
    },
    [instancesApiUrls.instanceTypes]: {
      body: instanceTypesBody([createInstanceType('t3.micro'), createInstanceType('t3.small')]),
    },
    [ENI_API]: {
      body: {
        networkInterfaces: [
          createNetworkInterface({
            networkInterfaceId: PRIMARY_ENI_ID,
            status: 'in-use',
            attachment: createAttachment({ instanceId: INSTANCE_ID }),
          }),
          createNetworkInterface({
            networkInterfaceId: SECOND_ENI_ID,
            status: 'in-use',
            attachment: createAttachment({ instanceId: INSTANCE_ID, deviceIndex: 1 }),
          }),
          createNetworkInterface({ networkInterfaceId: FREE_ENI_ID, attachment: null }),
        ],
      },
    },
    [`${ENI_API}/instance-options`]: { body: { instances: [] } },
    [ADDRESSES_API]: {
      body: {
        addresses: [
          createElasticIp({ allocationId: FREE_ADDRESS_ID, publicIp: '54.0.0.40' }),
          createElasticIp({
            allocationId: USED_ADDRESS_ID,
            publicIp: '54.0.0.41',
            instanceId: INSTANCE_ID,
            associationId: 'eipassoc-0b',
          }),
        ],
      },
    },
    [GROUPS_PATH]: {
      body: { autoScalingGroups: [group({ name: 'web', desiredCapacity: 1, maxSize: 3 })] },
    },
    '/api/ec2/volumes': {
      body: { volumes: [volume({ attachments: [attachment({ instanceId: INSTANCE_ID })] })] },
    },
    '/api/ec2/placement-groups': { body: { placementGroups: [] } },
    '/api/ec2/capacity-reservations': { body: { capacityReservations: [] } },
    [`/api/ec2/network/subnets?vpcId=${VPC_ID}`]: { body: { subnets: [] } },
    [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: { body: { securityGroups: [] } },
    ...extraRoutes,
  });
}

/** Opens the item of the details page's Actions menu and returns its dialog. */
async function openAction(user: UserEvent, name: string): Promise<Dialog> {
  await screen.findByRole('heading', { level: 1, name: /Instance summary/ });
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.type(screen.getByRole('combobox', { name: 'Filter actions' }), name);
  await user.click(await screen.findByRole('menuitem', { name }));
  return within(await screen.findByRole('dialog', { name }));
}

function check(name: RegExp) {
  return async (user: UserEvent, dialog: Dialog) =>
    user.click(await dialog.findByRole('checkbox', { name }));
}

function select(field: RegExp, option: RegExp) {
  return async (user: UserEvent, dialog: Dialog) => {
    await user.click(await dialog.findByRole('button', { name: field }));
    await user.click(await screen.findByRole('option', { name: option }));
  };
}

interface RefusedChange {
  action: string;
  instance?: Partial<InstanceDetail>;
  /** The last part of the setting's path, or the whole route of another request. */
  setting?: string;
  route?: string;
  /** Of the button that sends the change; "Save" when left out. */
  button?: string;
  header: string;
  /** What the user enters before the button works. */
  fill?: (user: UserEvent, dialog: Dialog) => Promise<void>;
}

const REFUSED_CHANGES: RefusedChange[] = [
  {
    action: 'Change instance type',
    instance: STOPPED,
    setting: 'instance-type',
    button: 'Apply',
    header: 'Failed to change the instance type',
    fill: select(/New instance type/, /t3\.small/),
  },
  {
    action: 'Change security groups',
    setting: 'security-groups',
    header: 'Failed to change security groups',
  },
  {
    action: 'Edit user data',
    instance: STOPPED,
    setting: 'user-data',
    header: 'Failed to update user data',
    fill: async (_user, dialog) => {
      fireEvent.change(await dialog.findByRole('textbox', { name: /New user data/ }), {
        target: { value: 'echo two' },
      });
    },
  },
  {
    action: 'Modify instance metadata options',
    setting: 'metadata-options',
    header: 'Failed to modify instance metadata options',
    fill: async (user, dialog) =>
      user.click(await dialog.findByRole('radio', { name: 'Optional' })),
  },
  {
    action: 'Modify IAM role',
    setting: 'iam-instance-profile',
    button: 'Update IAM role',
    header: 'Failed to modify the IAM role',
    fill: select(/^IAM role/, /web/),
  },
  {
    action: 'Change termination protection',
    setting: 'termination-protection',
    header: 'Failed to update termination protection',
    fill: check(/^Enable/),
  },
  {
    action: 'Change shutdown behavior',
    setting: 'shutdown-behavior',
    header: 'Failed to update shutdown behavior',
    fill: select(/Shutdown behavior/, /Terminate/),
  },
  {
    action: 'Change source/destination check',
    setting: 'source-dest-check',
    header: 'Failed to update source/destination check',
    fill: check(/^Stop/),
  },
  {
    action: 'Manage detailed monitoring',
    setting: 'monitoring',
    button: 'Confirm',
    header: 'Failed to change detailed monitoring',
    fill: check(/^Enable/),
  },
  {
    action: 'Change stop protection',
    setting: 'stop-protection',
    header: 'Failed to update stop protection',
    fill: check(/^Enable/),
  },
  {
    action: 'Change resource based naming options',
    setting: 'hostname-options',
    header: 'Failed to change the resource based naming options',
    fill: check(/IPv4 \(A record\)/),
  },
  {
    action: 'Manage bandwidth',
    instance: STOPPED,
    setting: 'bandwidth',
    header: 'Failed to change the bandwidth configuration',
    fill: select(/Instance bandwidth configuration/, /^EBS/),
  },
  {
    action: 'Modify instance placement',
    instance: STOPPED,
    setting: 'placement',
    header: 'Failed to modify the instance placement',
    fill: select(/^Tenancy/, /for your account only/),
  },
  {
    action: 'Modify Capacity Reservation settings',
    instance: STOPPED,
    setting: 'capacity-reservation',
    header: 'Failed to modify the Capacity Reservation settings',
    fill: async (user, dialog) => user.click(await dialog.findByRole('radio', { name: /^None/ })),
  },
  {
    action: 'Associate Elastic IP address',
    route: `POST ${ADDRESSES_API}/${FREE_ADDRESS_ID}/associate`,
    button: 'Associate',
    header: 'Failed to associate Elastic IP address',
    fill: select(/^Elastic IP address/, /54\.0\.0\.40/),
  },
  {
    action: 'Disassociate Elastic IP address',
    route: `POST ${ADDRESSES_API}/${USED_ADDRESS_ID}/disassociate`,
    button: 'Disassociate',
    header: 'Failed to disassociate Elastic IP address',
  },
  {
    action: 'Attach network interface',
    route: `POST ${ENI_API}/${FREE_ENI_ID}/attach`,
    button: 'Attach',
    header: 'Failed to attach network interface',
  },
  {
    action: 'Detach network interface',
    route: `POST ${ENI_API}/${SECOND_ENI_ID}/detach`,
    button: 'Detach',
    header: 'Failed to detach network interface',
  },
  {
    action: 'Detach volume',
    route: `POST /api/ec2/volumes/${VOLUME_ID}/detach`,
    button: 'Detach',
    header: `Failed to detach volume ${VOLUME_ID}`,
  },
  {
    action: 'Attach to Auto Scaling Group',
    route: `POST ${groupApiPath('web')}/instances/attach`,
    button: 'Attach',
    header: 'Failed to attach the instance to the Auto Scaling group',
  },
  {
    action: 'Manage IP addresses',
    route: `PUT ${ENI_API}/${PRIMARY_ENI_ID}/ip-addresses`,
    header: 'Failed to update the IP addresses',
    fill: async (user, dialog) =>
      user.click(await dialog.findByRole('button', { name: 'Assign new IPv4 address' })),
  },
];

describe('An instance change that the API refuses', () => {
  it.each(REFUSED_CHANGES)(
    'should show its error in "$action" and keep the change',
    async ({ action, instance = {}, setting, route, button = 'Save', header, fill }) => {
      // Arrange
      const user = userEvent.setup();
      const refusedRoute = route ?? `PUT ${instancesApiUrls.setting(INSTANCE_ID, setting ?? '')}`;
      mockInstance(instance, { [refusedRoute]: REFUSED });
      renderApp(ec2Paths.instance(INSTANCE_ID));
      const dialog = await openAction(user, action);
      await fill?.(user, dialog);
      const submit = dialog.getByRole('button', { name: button });
      await waitFor(() => expect(submit).toBeEnabled());

      // Act
      await user.click(submit);

      // Assert: the button works only while there is something to save
      await expectErrorInDialog(action, { header, message: MESSAGE });
      expect(submit).toBeEnabled();
    },
  );

  it('should drop the error about one network interface when another one is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    const action = 'Manage IP addresses';
    mockInstance({}, { [`PUT ${ENI_API}/${PRIMARY_ENI_ID}/ip-addresses`]: REFUSED });
    renderApp(ec2Paths.instance(INSTANCE_ID));
    const dialog = await openAction(user, action);
    await user.click(await dialog.findByRole('button', { name: 'Assign new IPv4 address' }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await dialog.findByRole('alert');

    // Act
    await user.click(dialog.getByRole('button', { name: /Network interface/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(SECOND_ENI_ID) }));

    // Assert
    expect(screen.queryByText(MESSAGE)).not.toBeInTheDocument();
  });

  it('should name the volume of the refused detach after another one is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    const otherVolumeId = 'vol-0000000000000000c';
    const volumes = [VOLUME_ID, otherVolumeId].map((volumeId) =>
      volume({ volumeId, attachments: [attachment({ instanceId: INSTANCE_ID })] }),
    );
    mockInstance(
      {},
      {
        '/api/ec2/volumes': { body: { volumes } },
        [`POST /api/ec2/volumes/${VOLUME_ID}/detach`]: REFUSED,
      },
    );
    renderApp(ec2Paths.instance(INSTANCE_ID));
    const dialog = await openAction(user, 'Detach volume');
    await select(/^Volume/, new RegExp(VOLUME_ID))(user, dialog);
    await user.click(dialog.getByRole('button', { name: 'Detach' }));
    await dialog.findByRole('alert');

    // Act
    await select(/^Volume/, new RegExp(otherVolumeId))(user, dialog);

    // Assert
    expect(dialog.getByRole('alert')).toHaveTextContent(`Failed to detach volume ${VOLUME_ID}`);
  });
});
