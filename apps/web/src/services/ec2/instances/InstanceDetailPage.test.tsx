import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  createInstanceDetail,
  createInstanceType,
  INSTANCE_ID,
  instancesApiUrls,
  instanceTypesBody,
} from './instances-test-data';

type User = ReturnType<typeof userEvent.setup>;

function menuButton(name: string): HTMLElement {
  const button = screen
    .getAllByRole('button', { name })
    .find((candidate) => candidate.hasAttribute('aria-haspopup'));
  if (!button) throw new Error(`No ${name} menu`);
  return button;
}

/** Expandable groups cannot open in jsdom, so the actions are found through the filter. */
async function chooseAction(user: User, text: string): Promise<void> {
  await user.click(menuButton('Actions'));
  await user.type(screen.getByRole('combobox', { name: 'Filter actions' }), text);
  await user.click(screen.getByRole('menuitem', { name: new RegExp(text) }));
}

describe('InstanceDetailPage', () => {
  it('should show the summary with the instance values', async () => {
    // Arrange
    mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail() } },
    });

    // Act
    renderApp(ec2Paths.instance(INSTANCE_ID));

    // Assert
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: `Instance summary for ${INSTANCE_ID} (web)`,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('54.0.0.32 [Public IP]')).toBeInTheDocument();
    expect(screen.getByText(`IP name: ip-172-31-0-5.ec2.internal`)).toBeInTheDocument();
    expect(screen.getByText('Required')).toBeInTheDocument();
    expect(
      screen.getByText(`arn:aws:ec2:us-east-1:000000000000:instance/${INSTANCE_ID}`),
    ).toBeInTheDocument();
    expect(screen.getByText('al2023-ami-2023.6.20241121.0-kernel-6.1-x86_64')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Monitoring' })).not.toBeInTheDocument();
  });

  it('should link the VPC and subnet IDs of the summary to the VPC pages', async () => {
    // Arrange
    const instance = createInstanceDetail();
    mockApi({ [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance } } });

    // Act
    renderApp(ec2Paths.instance(INSTANCE_ID));

    // Assert
    const [vpcLink] = await screen.findAllByRole('link', { name: instance.vpcId ?? '' });
    expect(vpcLink).toHaveAttribute('href', `/vpc/vpcs/${instance.vpcId}`);
    const [subnetLink] = screen.getAllByRole('link', { name: instance.subnetId ?? '' });
    expect(subnetLink).toHaveAttribute('href', `/vpc/subnets/${instance.subnetId}`);
    expect(screen.getAllByRole('button', { name: 'Copy VPC ID' }).length).toBeGreaterThan(0);
  });

  it('should show the not found state for an unknown instance', async () => {
    // Arrange
    mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: {
        status: 404,
        body: errorBody('InvalidInstanceID.NotFound', 'Not found'),
      },
    });

    // Act
    renderApp(ec2Paths.instance(INSTANCE_ID));

    // Assert
    expect(await screen.findByText('Instance not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Instances' })).toHaveAttribute(
      'href',
      ec2Paths.instances,
    );
  });

  it('should show the status checks in the console words', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: {
        body: {
          instance: createInstanceDetail({
            statusChecks: { systemStatus: 'ok', instanceStatus: 'initializing' },
          }),
        },
      },
    });
    renderApp(ec2Paths.instance(INSTANCE_ID));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Status and alarms' }));

    // Assert
    expect(screen.getByText('System reachability check passed')).toBeInTheDocument();
    expect(screen.getByText('Initializing')).toBeInTheDocument();
  });

  it('should list the inbound and outbound rules of the instance groups', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail() } },
      [instancesApiUrls.setting(INSTANCE_ID, 'security-group-rules')]: {
        body: {
          securityGroupRules: [
            {
              securityGroupRuleId: 'sgr-0000000000000000e',
              groupId: 'sg-0000000000000000d',
              name: null,
              isEgress: false,
              ipProtocol: 'tcp',
              fromPort: 22,
              toPort: 22,
              cidrIpv4: '0.0.0.0/0',
              cidrIpv6: null,
              prefixListId: null,
              referencedGroupId: null,
              description: 'SSH',
            },
          ],
        },
      },
    });
    renderApp(ec2Paths.instance(INSTANCE_ID));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Security' }));

    // Assert
    const inbound = within(await screen.findByRole('table', { name: 'Inbound rules' }));
    expect(await inbound.findByText('sgr-0000000000000000e')).toBeInTheDocument();
    expect(inbound.getByText('TCP')).toBeInTheDocument();
    expect(inbound.getByText('0.0.0.0/0')).toBeInTheDocument();
    expect(screen.getByText('No outbound rules')).toBeInTheDocument();
  });

  it('should turn on termination protection', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail() } },
      [`PUT ${instancesApiUrls.setting(INSTANCE_ID, 'termination-protection')}`]: { status: 204 },
    });
    renderApp(ec2Paths.instance(INSTANCE_ID));
    await screen.findByRole('heading', { level: 1, name: /Instance summary/ });
    await chooseAction(user, 'Change termination protection');
    const dialog = await screen.findByRole('dialog', { name: 'Change termination protection' });

    // Act
    await user.click(within(dialog).getByRole('checkbox', { name: /Enable/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated termination protection for ${INSTANCE_ID}`),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(
        fetchMock,
        'PUT',
        instancesApiUrls.setting(INSTANCE_ID, 'termination-protection'),
      ),
    ).toEqual([{ enabled: true }]);
  });

  it('should offer only the instance types of its zone when changing the type', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: {
        body: { instance: createInstanceDetail({ state: 'stopped', statusChecks: null }) },
      },
      [instancesApiUrls.instanceTypes]: {
        body: instanceTypesBody([
          createInstanceType('t3.micro'),
          createInstanceType('t3.small', { vcpus: 2, memoryGiB: 2 }),
          createInstanceType('t3.zonal', { availabilityZones: ['us-east-1c'] }),
        ]),
      },
      [`PUT ${instancesApiUrls.setting(INSTANCE_ID, 'instance-type')}`]: { status: 204 },
    });
    renderApp(ec2Paths.instance(INSTANCE_ID));
    await screen.findByRole('heading', { level: 1, name: /Instance summary/ });
    await chooseAction(user, 'Change instance type');
    const dialog = await screen.findByRole('dialog', { name: 'Change instance type' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: /New instance type/ }));
    expect(within(dialog).queryByText('t3.zonal')).not.toBeInTheDocument();
    await user.click(await within(dialog).findByText('t3.small'));
    await user.click(within(dialog).getByRole('button', { name: 'Apply' }));

    // Assert
    expect(
      await screen.findByText(
        `Successfully changed the instance type of ${INSTANCE_ID} to t3.small`,
      ),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PUT', instancesApiUrls.setting(INSTANCE_ID, 'instance-type')),
    ).toEqual([{ instanceType: 't3.small' }]);
  });

  it('should save edited user data', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: {
        body: { instance: createInstanceDetail({ state: 'stopped', statusChecks: null }) },
      },
      [`GET ${instancesApiUrls.setting(INSTANCE_ID, 'user-data')}`]: {
        body: { userData: '#!/bin/bash\necho one' },
      },
      [`PUT ${instancesApiUrls.setting(INSTANCE_ID, 'user-data')}`]: { status: 204 },
    });
    renderApp(ec2Paths.instance(INSTANCE_ID));
    await screen.findByRole('heading', { level: 1, name: /Instance summary/ });
    await chooseAction(user, 'Edit user data');
    const dialog = await screen.findByRole('dialog', { name: 'Edit user data' });
    const textarea = await within(dialog).findByRole('textbox', { name: /New user data/ });

    // Act
    await user.clear(textarea);
    await user.type(textarea, 'echo two');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated user data for ${INSTANCE_ID}`),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PUT', instancesApiUrls.setting(INSTANCE_ID, 'user-data')),
    ).toEqual([{ userData: 'echo two' }]);
  });

  it('should remove the IAM role with No IAM role', async () => {
    // Arrange
    const user = userEvent.setup();
    const profileArn = 'arn:aws:iam::000000000000:instance-profile/web';
    const fetchMock = mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: {
        body: {
          instance: createInstanceDetail({
            iamInstanceProfileArn: profileArn,
            iamRoleName: 'web-role',
          }),
        },
      },
      [instancesApiUrls.instanceProfiles]: {
        body: {
          instanceProfiles: [
            {
              instanceProfileName: 'web',
              instanceProfileId: 'AIPA1',
              arn: profileArn,
              roleNames: ['web-role'],
            },
          ],
        },
      },
      [`PUT ${instancesApiUrls.setting(INSTANCE_ID, 'iam-instance-profile')}`]: { status: 204 },
    });
    renderApp(ec2Paths.instance(INSTANCE_ID));
    await screen.findByRole('heading', { level: 1, name: /Instance summary/ });
    await chooseAction(user, 'Modify IAM role');
    const dialog = await screen.findByRole('dialog', { name: 'Modify IAM role' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: /^IAM role/ }));
    await user.click(await within(dialog).findByText('No IAM role'));
    await user.click(within(dialog).getByRole('button', { name: 'Update IAM role' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the IAM role of ${INSTANCE_ID}`),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(
        fetchMock,
        'PUT',
        instancesApiUrls.setting(INSTANCE_ID, 'iam-instance-profile'),
      ),
    ).toEqual([{ instanceProfileArn: null }]);
  });
});
