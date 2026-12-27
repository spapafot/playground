import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createSubnet, NETWORK_MOCKS, SUBNET_ID, VPC_ID } from '../subnets/subnet-test-data';
import type { NetworkAclRule, NetworkAclSummary } from './network-acls-api';

const ACLS_API = '/api/vpc/network-acls';
const ACL_ID = 'acl-0aaa';
const DEFAULT_ACL_ID = 'acl-0def';
const OTHER_SUBNET_ID = 'subnet-0other';

const HTTP_RULE: NetworkAclRule = {
  ruleNumber: 100,
  protocol: '6',
  action: 'allow',
  cidrBlock: '0.0.0.0/0',
  ipv6CidrBlock: null,
  portRange: { from: 80, to: 80 },
  icmp: null,
};
const FINAL_RULE: NetworkAclRule = {
  ...HTTP_RULE,
  ruleNumber: 32_767,
  protocol: '-1',
  action: 'deny',
  portRange: null,
};

function networkAcl(overrides: Partial<NetworkAclSummary> = {}): NetworkAclSummary {
  return {
    networkAclId: ACL_ID,
    name: 'web',
    vpcId: VPC_ID,
    isDefault: false,
    ownerId: '000000000000',
    subnetIds: [],
    inboundRules: [HTTP_RULE, FINAL_RULE],
    outboundRules: [FINAL_RULE],
    tags: [{ key: 'Name', value: 'web' }],
    ...overrides,
  };
}

const DEFAULT_ACL = networkAcl({
  networkAclId: DEFAULT_ACL_ID,
  name: null,
  isDefault: true,
  subnetIds: [SUBNET_ID],
  tags: [],
});
const SUBNETS = [
  createSubnet({ networkAclId: DEFAULT_ACL_ID }),
  createSubnet({ subnetId: OTHER_SUBNET_ID, name: 'app-b', networkAclId: ACL_ID }),
];
const SUBNETS_ROUTE = {
  [`/api/vpc/subnets?vpcId=${VPC_ID}`]: { body: { subnets: SUBNETS } },
};

describe('Network ACLs list', () => {
  it('should keep a default ACL and one with subnets from being deleted', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [ACLS_API]: {
        body: { networkAcls: [networkAcl({ subnetIds: [OTHER_SUBNET_ID] }), DEFAULT_ACL] },
      },
    });
    renderApp('/vpc/network-acls');

    // Act and assert
    await user.click(await screen.findByRole('radio', { name: `Select ${DEFAULT_ACL_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    expect(screen.getByText(/default network ACL of a VPC cannot be deleted/)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('radio', { name: `Select ${ACL_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    expect(screen.getByText(/Move its subnets to another network ACL/)).toBeInTheDocument();
  });

  it('should report the delete after the list has dropped the ACL', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [ACLS_API]: () => ({
        body: { networkAcls: isDeleted ? [DEFAULT_ACL] : [networkAcl(), DEFAULT_ACL] },
      }),
      [`DELETE ${ACLS_API}/${ACL_ID}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp('/vpc/network-acls');
    await user.click(await screen.findByRole('radio', { name: `Select ${ACL_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete network ACL' }));
    expect(await screen.findByRole('dialog', { name: 'Delete network ACL' })).toBeInTheDocument();
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Network ACL ${ACL_ID} was deleted.`)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(ACL_ID)).not.toBeInTheDocument());
  });
});

describe('Create network ACL', () => {
  it('should ask for the VPC and create the ACL in it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...NETWORK_MOCKS,
      [`POST ${ACLS_API}`]: { status: 201, body: { networkAcl: networkAcl() } },
      [`${ACLS_API}/${ACL_ID}`]: { body: { networkAcl: networkAcl() } },
    });
    renderApp('/vpc/network-acls/create');
    const submit = await screen.findByRole('button', { name: 'Create network ACL' });

    // Act and assert
    await user.click(submit);
    expect(await screen.findByText('Select a VPC.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^VPC/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(VPC_ID) }));
    await user.click(submit);
    expect(await screen.findByText(`Network ACL ${ACL_ID} was created.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ACLS_API)).toEqual([{ vpcId: VPC_ID, tags: [] }]);
  });
});

describe('Network ACL details', () => {
  it('should show the rules, and say that the emulator does not apply them', async () => {
    // Arrange
    mockApi({ [`${ACLS_API}/${ACL_ID}`]: { body: { networkAcl: networkAcl() } } });

    // Act
    renderApp(`/vpc/network-acls/${ACL_ID}`);

    // Assert
    const table = await screen.findByRole('table', { name: 'Inbound rules' });
    expect(within(table).getByRole('row', { name: /100 HTTP \(80\) TCP \(6\) 80/ })).toBeVisible();
    expect(within(table).getByRole('row', { name: /\* All traffic All All/ })).toBeVisible();
    expect(
      screen.getByText(/does not filter pings or the traffic from a load balancer/),
    ).toBeInTheDocument();
  });

  it('should say so when the ACL does not exist', async () => {
    // Arrange
    mockApi({
      [`${ACLS_API}/${ACL_ID}`]: {
        status: 404,
        body: errorBody('InvalidNetworkAclID.NotFound', 'does not exist'),
      },
    });

    // Act
    renderApp(`/vpc/network-acls/${ACL_ID}`);

    // Assert
    expect(await screen.findByText('Network ACL not found')).toBeInTheDocument();
  });
});

describe('Edit inbound rules', () => {
  it('should show what is wrong, then send every rule except the final deny', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`${ACLS_API}/${ACL_ID}`]: { body: { networkAcl: networkAcl() } },
      [`PUT ${ACLS_API}/${ACL_ID}/rules/inbound`]: { status: 204 },
    });
    renderApp(`/vpc/network-acls/${ACL_ID}/edit-inbound-rules`);
    await user.click(await screen.findByRole('button', { name: 'Add new rule' }));

    // Act and assert
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/Enter a port from 0 to 65535/)).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Port range of rule 2' }), '1024-2048');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText(/The inbound rules of network ACL .* were updated/),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${ACLS_API}/${ACL_ID}/rules/inbound`)).toEqual([
      {
        rules: [HTTP_RULE, { ...HTTP_RULE, ruleNumber: 200, portRange: { from: 1024, to: 2048 } }],
        previousRules: [HTTP_RULE],
      },
    ]);
  });
});

describe('Edit pages of a network ACL', () => {
  it.each([
    ['edit-inbound-rules', 'Save changes', 'rules/inbound'],
    ['edit-subnet-associations', 'Save associations', 'subnet-associations'],
  ])(
    'should close %s without a request or message when nothing changed',
    async (page, saveLabel, saveApi) => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...SUBNETS_ROUTE,
        [`${ACLS_API}/${ACL_ID}`]: {
          body: { networkAcl: networkAcl({ subnetIds: [OTHER_SUBNET_ID] }) },
        },
      });
      renderApp(`/vpc/network-acls/${ACL_ID}/${page}`);

      // Act
      await user.click(await screen.findByRole('button', { name: saveLabel }));

      // Assert
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: saveLabel })).not.toBeInTheDocument(),
      );
      expect(getRequestBodies(fetchMock, 'PUT', `${ACLS_API}/${ACL_ID}/${saveApi}`)).toEqual([]);
      expect(screen.queryByRole('button', { name: 'Dismiss notification' })).toBeNull();
    },
  );
});

describe('Edit subnet associations of a network ACL', () => {
  it('should send the picked subnets', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...SUBNETS_ROUTE,
      [`${ACLS_API}/${ACL_ID}`]: {
        body: { networkAcl: networkAcl({ subnetIds: [OTHER_SUBNET_ID] }) },
      },
      [`PUT ${ACLS_API}/${ACL_ID}/subnet-associations`]: { status: 204 },
    });
    renderApp(`/vpc/network-acls/${ACL_ID}/edit-subnet-associations`);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: `Select ${SUBNET_ID}` }));
    await user.click(screen.getByRole('checkbox', { name: `Select ${OTHER_SUBNET_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Save associations' }));

    // Assert
    expect(await screen.findByText(/The subnets of network ACL .* were updated/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${ACLS_API}/${ACL_ID}/subnet-associations`)).toEqual(
      [{ subnetIds: [SUBNET_ID], previousSubnetIds: [OTHER_SUBNET_ID] }],
    );
  });

  it('should show why a save was refused after the subnets changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = `The subnet associations of ${ACL_ID} changed since you opened this page.`;
    mockApi({
      ...SUBNETS_ROUTE,
      [`${ACLS_API}/${ACL_ID}`]: { body: { networkAcl: networkAcl() } },
      [`PUT ${ACLS_API}/${ACL_ID}/subnet-associations`]: {
        status: 409,
        body: errorBody('ChangedSinceOpened', message),
      },
    });
    renderApp(`/vpc/network-acls/${ACL_ID}/edit-subnet-associations`);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: `Select ${SUBNET_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Save associations' }));

    // Assert
    expect(await screen.findByText(message)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Save associations' })).toBeVisible();
  });

  it('should not let the default ACL clear its own subnets', async () => {
    // Arrange
    mockApi({
      ...SUBNETS_ROUTE,
      [`${ACLS_API}/${DEFAULT_ACL_ID}`]: { body: { networkAcl: DEFAULT_ACL } },
    });

    // Act
    renderApp(`/vpc/network-acls/${DEFAULT_ACL_ID}/edit-subnet-associations`);

    // Assert
    expect(await screen.findByRole('checkbox', { name: `Select ${SUBNET_ID}` })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: `Select ${OTHER_SUBNET_ID}` })).toBeEnabled();
  });
});

describe('Network ACL of a subnet', () => {
  const SUBNET_API = `/api/vpc/subnets/${SUBNET_ID}`;

  it('should show the ACL and its rules on the Network ACL tab', async () => {
    // Arrange
    mockApi({
      [SUBNET_API]: { body: { subnet: createSubnet({ networkAclId: ACL_ID }) } },
      [`${ACLS_API}/${ACL_ID}`]: { body: { networkAcl: networkAcl() } },
    });

    // Act
    renderApp(`/vpc/subnets/${SUBNET_ID}?tab=network-acl`);

    // Assert
    expect(await screen.findByRole('link', { name: `${ACL_ID} | web` })).toHaveAttribute(
      'href',
      `/vpc/network-acls/${ACL_ID}`,
    );
    expect(screen.getByRole('table', { name: 'Outbound rules' })).toBeInTheDocument();
  });

  it('should save the chosen ACL from "Replace network ACL"', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [SUBNET_API]: { body: { subnet: createSubnet({ networkAclId: DEFAULT_ACL_ID }) } },
      [`${ACLS_API}?vpcId=${VPC_ID}`]: { body: { networkAcls: [networkAcl(), DEFAULT_ACL] } },
      [`${ACLS_API}/${DEFAULT_ACL_ID}`]: { body: { networkAcl: DEFAULT_ACL } },
      [`PUT ${SUBNET_API}/network-acl`]: { status: 204 },
    });
    renderApp(`/vpc/subnets/${SUBNET_ID}?tab=network-acl`);
    await user.click(await screen.findByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Replace network ACL' }));

    // Act
    await user.click(await screen.findByRole('button', { name: /^Network ACL ID/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(ACL_ID) }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(/changed the network ACL association/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${SUBNET_API}/network-acl`)).toEqual([
      { networkAclId: ACL_ID },
    ]);
  });
});
