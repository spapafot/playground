import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { createGroup, GROUP_ID, SECURITY_GROUPS_API, VPC_ID } from './security-group-test-data';
import type { VpcAssociation } from './security-group-types';

const ASSOCIATIONS_API = `${SECURITY_GROUPS_API}/${GROUP_ID}/vpc-associations`;
const OWN_VPC_ID = 'vpc-0000000000000000a';
const OTHER_VPC_ID = 'vpc-0000000000000000b';

function vpc(vpcId: string, isDefault = false) {
  return { vpcId, name: null, cidrBlock: '10.0.0.0/16', isDefault, state: 'available' };
}

function association(vpcId: string, state = 'associated'): VpcAssociation {
  return { vpcId, vpcOwnerId: '000000000000', state, stateReason: null };
}

function commonRoutes(groupName = 'web') {
  return {
    [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: {
      body: { securityGroup: createGroup({ groupName, vpcId: OWN_VPC_ID }) },
    },
    '/api/ec2/network/vpcs': {
      body: { vpcs: [vpc(VPC_ID, true), vpc(OWN_VPC_ID), vpc(OTHER_VPC_ID)] },
    },
  };
}

async function openTab(user: ReturnType<typeof userEvent.setup>) {
  renderApp(ec2Paths.securityGroup(GROUP_ID));
  await user.click(await screen.findByRole('tab', { name: 'VPC associations' }));
}

describe('VpcAssociationsTab', () => {
  it('should associate a VPC other than the default VPC and the one of the group', async () => {
    // Arrange
    const user = userEvent.setup();
    let vpcAssociations: VpcAssociation[] = [];
    const fetchMock = mockApi({
      ...commonRoutes(),
      [ASSOCIATIONS_API]: () => ({ body: { vpcAssociations } }),
      [`POST ${ASSOCIATIONS_API}`]: () => {
        vpcAssociations = [association(OTHER_VPC_ID, 'associating')];
        return { status: 201, body: { vpcAssociation: { vpcId: OTHER_VPC_ID } } };
      },
    });
    await openTab(user);
    expect(await screen.findByText('No VPC associations')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Associate VPC' }));
    const dialog = await screen.findByRole('dialog', { name: 'Associate VPC' });

    // Act
    await user.click(await within(dialog).findByRole('button', { name: /VPC ID/ }));
    const options = await within(dialog).findAllByRole('option');
    await user.click(options[0] as HTMLElement);
    await user.click(within(dialog).getByRole('button', { name: 'Associate VPC' }));

    // Assert
    expect(options).toHaveLength(1);
    expect(
      await screen.findByText(
        `Started associating ${OTHER_VPC_ID} with security group ${GROUP_ID}`,
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ASSOCIATIONS_API)).toEqual([
      { vpcId: OTHER_VPC_ID },
    ]);
    expect(await screen.findByText('Associating')).toBeInTheDocument();
  });

  it('should keep the dialog open with the message when the VPC still uses the group', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...commonRoutes(),
      [ASSOCIATIONS_API]: { body: { vpcAssociations: [association(OTHER_VPC_ID)] } },
      [`DELETE ${ASSOCIATIONS_API}/${OTHER_VPC_ID}`]: {
        status: 409,
        body: errorBody('SecurityGroupVpcAssociationInUse', 'You cannot disassociate the group'),
      },
    });
    await openTab(user);
    expect(await screen.findByRole('link', { name: OTHER_VPC_ID })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Disassociate VPC' }));

    // Act
    const dialog = await screen.findByRole('dialog', { name: 'Disassociate VPC' });
    await within(dialog).findByText(OTHER_VPC_ID);
    await user.click(within(dialog).getByRole('button', { name: 'Disassociate VPC' }));

    // Assert
    expect(
      await within(dialog).findByText('You cannot disassociate the group'),
    ).toBeInTheDocument();
  });

  it('should not offer to associate a VPC with a default security group', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ ...commonRoutes('default'), [ASSOCIATIONS_API]: { body: { vpcAssociations: [] } } });

    // Act
    await openTab(user);

    // Assert
    expect(await screen.findByRole('button', { name: 'Associate VPC' })).toBeDisabled();
    expect(
      screen.getByText('A default security group cannot be associated with another VPC.'),
    ).toBeInTheDocument();
  });
});
