import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { mockApi } from '../../../test/test-utils';
import type {
  AvailabilityZoneSummary,
  SecurityGroupOption,
  SubnetSummary,
  VpcSummary,
} from '../shared/ec2-shared-types';
import { AvailabilityZoneSelect } from './AvailabilityZoneSelect';
import { renderWithProviders } from './ec2-component-test-utils';
import { SecurityGroupMultiselect } from './SecurityGroupMultiselect';
import { SubnetSelect } from './SubnetSelect';
import { VpcSelect } from './VpcSelect';

const VPC_ID = 'vpc-00000000000000001';

const VPCS: VpcSummary[] = [
  {
    vpcId: 'vpc-0aaa',
    name: 'lab',
    cidrBlock: '10.0.0.0/16',
    isDefault: false,
    state: 'available',
  },
  { vpcId: VPC_ID, name: null, cidrBlock: '172.31.0.0/16', isDefault: true, state: 'available' },
];

const SUBNETS: SubnetSummary[] = [
  {
    subnetId: 'subnet-0001',
    name: null,
    vpcId: VPC_ID,
    availabilityZone: 'us-east-1a',
    availabilityZoneId: 'use1-az1',
    cidrBlock: '172.31.0.0/20',
    availableIpAddressCount: 4091,
    defaultForAz: true,
    mapPublicIpOnLaunch: true,
    state: 'available',
  },
];

const ZONES: AvailabilityZoneSummary[] = ['a', 'b', 'c'].map((letter, index) => ({
  zoneName: `us-east-1${letter}`,
  zoneId: `use1-az${index + 1}`,
  zoneType: 'availability-zone',
  state: 'available',
  regionName: 'us-east-1',
}));

const GROUPS: SecurityGroupOption[] = [
  {
    groupId: 'sg-0001',
    groupName: 'default',
    description: 'default VPC security group',
    vpcId: VPC_ID,
  },
  { groupId: 'sg-0002', groupName: 'web', description: 'Web servers', vpcId: VPC_ID },
];

/** Cloudscape selects open from their trigger button. */
async function openSelect(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name: new RegExp(name) }));
  return within(screen.getByRole('listbox'));
}

describe('VpcSelect', () => {
  it('should report the default VPC when asked and mark it in the options', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ '/api/ec2/network/vpcs': { body: { vpcs: VPCS } } });
    const onChange = vi.fn();

    // Act
    renderWithProviders(
      <VpcSelect selectedVpcId={null} onChange={onChange} selectDefault ariaLabel="VPC" />,
    );

    // Assert
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(VPC_ID));
    const listbox = await openSelect(user, 'VPC');
    expect(listbox.getByText(`${VPC_ID} (default)`)).toBeInTheDocument();
    expect(listbox.getByText('lab')).toBeInTheDocument();
  });
});

describe('SubnetSelect', () => {
  it('should offer "No preference" first and report it as null', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`/api/ec2/network/subnets?vpcId=${VPC_ID}`]: { body: { subnets: SUBNETS } },
    });
    const onChange = vi.fn();
    renderWithProviders(
      <SubnetSelect
        vpcId={VPC_ID}
        selectedSubnetId="subnet-0001"
        onChange={onChange}
        allowNoPreference
        ariaLabel="Subnet"
      />,
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const listbox = await openSelect(user, 'Subnet');

    // Act
    await user.click(listbox.getByText('No preference'));

    // Assert
    expect(onChange).toHaveBeenCalledWith(null);
  });
});

describe('AvailabilityZoneSelect', () => {
  it('should list only the given zones', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ '/api/ec2/network/availability-zones': { body: { availabilityZones: ZONES } } });
    renderWithProviders(
      <AvailabilityZoneSelect
        selectedZone={null}
        onChange={vi.fn()}
        zoneNames={['us-east-1a', 'us-east-1c']}
        ariaLabel="Availability Zone"
      />,
    );
    await screen.findByRole('button', { name: /Availability Zone/ });
    await waitFor(() =>
      expect(screen.queryByText('Loading Availability Zones')).not.toBeInTheDocument(),
    );

    // Act
    const listbox = await openSelect(user, 'Availability Zone');

    // Assert
    expect(listbox.getAllByRole('option').map((option) => option.textContent)).toEqual([
      expect.stringContaining('us-east-1a'),
      expect.stringContaining('us-east-1c'),
    ]);
  });
});

describe('SecurityGroupMultiselect', () => {
  it('should add a group to the selected IDs', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: {
        body: { securityGroups: GROUPS },
      },
    });
    const onChange = vi.fn();
    renderWithProviders(
      <SecurityGroupMultiselect
        vpcId={VPC_ID}
        selectedGroupIds={['sg-0001']}
        onChange={onChange}
        ariaLabel="Security groups"
      />,
    );
    await screen.findByText('default');

    // Act
    const listbox = await openSelect(user, 'Security groups');
    await user.click(listbox.getByText('web'));

    // Assert
    expect(onChange).toHaveBeenCalledWith(['sg-0001', 'sg-0002']);
  });

  it('should offer the associated groups of other VPCs only when asked to', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: {
        body: {
          securityGroups: [
            ...GROUPS,
            { groupId: 'sg-0003', groupName: 'shared', description: '', vpcId: 'vpc-0other' },
          ],
        },
      },
    });
    renderWithProviders(
      <>
        <SecurityGroupMultiselect
          vpcId={VPC_ID}
          selectedGroupIds={[]}
          onChange={vi.fn()}
          ariaLabel="Rule groups"
        />
        <SecurityGroupMultiselect
          vpcId={VPC_ID}
          includeAssociated
          selectedGroupIds={[]}
          onChange={vi.fn()}
          ariaLabel="Interface groups"
        />
      </>,
    );

    // Act
    const interfaceGroups = await openSelect(user, 'Interface groups');
    const hasShared = interfaceGroups.queryByText('shared') !== null;
    await user.keyboard('{Escape}');
    const ruleGroups = await openSelect(user, 'Rule groups');

    // Assert
    expect(hasShared).toBe(true);
    expect(ruleGroups.getAllByRole('option')).toHaveLength(GROUPS.length);
  });

  it('should show and keep a selected group that is not in the list', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: { body: { securityGroups: GROUPS } },
    });
    const onChange = vi.fn();
    renderWithProviders(
      <SecurityGroupMultiselect
        vpcId={VPC_ID}
        selectedGroupIds={['sg-0009']}
        onChange={onChange}
        ariaLabel="Security groups"
      />,
    );
    const token = await screen.findByRole('button', { name: 'Remove sg-0009' });

    // Act
    const listbox = await openSelect(user, 'Security groups');
    await user.click(listbox.getByText('web'));

    // Assert
    expect(token).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledWith(['sg-0009', 'sg-0002']);
  });
});
