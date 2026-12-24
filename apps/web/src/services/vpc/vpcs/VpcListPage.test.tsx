import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { vpcPaths } from '../vpc-paths';
import {
  createOtherResources,
  createResourceMap,
  createVpcDetail,
  createVpcSummary,
  DEFAULT_VPC_ID,
  defaultVpc,
  VPC_ID,
  vpcApi,
  VPCS_API,
} from './vpc-test-data';
import type { ResourceMapConnectionType } from './vpcs-types';

function rowOf(vpcId: string): HTMLElement {
  const row = screen.getByRole('link', { name: vpcId }).closest('tr');
  if (!row) throw new Error(`No row for ${vpcId}`);
  return row;
}

async function openActions(user: ReturnType<typeof userEvent.setup>, vpcId: string) {
  await user.click(await screen.findByRole('radio', { name: `Select ${vpcId}` }));
  await user.click(screen.getByRole('button', { name: 'Actions' }));
}

describe('VpcListPage', () => {
  it('should list the VPCs with the captured columns and values', async () => {
    // Arrange
    mockApi({
      [VPCS_API]: {
        body: {
          vpcs: [
            createVpcSummary({
              encryptionControl: { id: 'vec-0aaa', mode: 'enforce', state: 'available' },
            }),
            defaultVpc,
          ],
        },
      },
    });

    // Act
    renderApp(vpcPaths.vpcs);

    // Assert
    expect(await screen.findByRole('link', { name: VPC_ID })).toHaveAttribute(
      'href',
      `/vpc/vpcs/${VPC_ID}`,
    );
    const row = within(rowOf(VPC_ID));
    expect(row.getByText('lc-vpc-a-app')).toBeInTheDocument();
    expect(row.getByText('Available')).toBeInTheDocument();
    expect(row.getByText('vec-0aaa')).toBeInTheDocument();
    expect(row.getByText('Enforce')).toBeInTheDocument();
    expect(row.getByText('Off')).toBeInTheDocument();
    expect(row.getByRole('link', { name: 'rtb-0main' })).toHaveAttribute(
      'href',
      '/vpc/route-tables/rtb-0main',
    );
    expect(row.getByText('No')).toBeInTheDocument();
    expect(within(rowOf(DEFAULT_VPC_ID)).getByText('Yes')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Your VPCs/ })).toHaveTextContent('(2)');
    expect(screen.getByPlaceholderText('Filter VPCs by attribute or tag')).toBeVisible();
  });

  it('should show the empty state with Create VPC when there are no VPCs', async () => {
    // Arrange
    mockApi({ [VPCS_API]: { body: { vpcs: [] } } });

    // Act
    renderApp(vpcPaths.vpcs);

    // Assert
    expect(await screen.findByText('No VPCs')).toBeInTheDocument();
    expect(screen.getByText("You don't have any VPCs in this Region.")).toBeInTheDocument();
  });

  it('should show the load error instead of the empty state when the list fails', async () => {
    // Arrange
    mockApi({
      [VPCS_API]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'emulator down') },
    });

    // Act
    renderApp(vpcPaths.vpcs);

    // Assert
    expect(await screen.findByText(/emulator down/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
    expect(screen.queryByText('No VPCs')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Your VPCs/ })).not.toHaveTextContent(
      '(0)',
    );
  });

  it('should keep the selection-dependent actions disabled until a row is selected', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [VPCS_API]: { body: { vpcs: [createVpcSummary()] } } });
    renderApp(vpcPaths.vpcs);
    await screen.findByRole('link', { name: VPC_ID });

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(screen.getByRole('menuitem', { name: 'Create VPC' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: 'Edit VPC settings' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: 'Delete VPC' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should disable Create default VPC while the Region has a default VPC', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [VPCS_API]: { body: { vpcs: [createVpcSummary(), defaultVpc] } } });
    renderApp(vpcPaths.vpcs);
    await screen.findByRole('link', { name: VPC_ID });

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    const item = screen.getByRole('menuitem', { name: /Create default VPC/ });
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(item).toHaveAccessibleDescription('This Region already has a default VPC.');
  });

  it('should create the default VPC when the Region has none', async () => {
    // Arrange
    const user = userEvent.setup();
    let vpcs = [createVpcSummary()];
    const fetchMock = mockApi({
      [VPCS_API]: () => ({ body: { vpcs } }),
      [`POST ${VPCS_API}/default`]: () => {
        vpcs = [...vpcs, defaultVpc];
        return { status: 201, body: { vpc: createVpcDetail(defaultVpc) } };
      },
    });
    renderApp(vpcPaths.vpcs);
    await screen.findByRole('link', { name: VPC_ID });

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Create default VPC' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Create default VPC' }));
    await user.click(dialog.getByRole('button', { name: 'Create default VPC' }));

    // Assert
    expect(await screen.findByText('The default VPC was created.')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: DEFAULT_VPC_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${VPCS_API}/default`)).toHaveLength(1);
    expect(screen.queryByRole('dialog', { name: 'Create default VPC' })).not.toBeInTheDocument();
  });

  it('should disable Delete VPC for the default VPC with the reason', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [VPCS_API]: { body: { vpcs: [defaultVpc] } },
      [vpcApi(DEFAULT_VPC_ID)]: { body: { vpc: createVpcDetail(defaultVpc) } },
      [vpcApi(DEFAULT_VPC_ID, '/resource-map')]: {
        body: { resourceMap: createResourceMap({ vpcId: DEFAULT_VPC_ID }) },
      },
    });
    renderApp(vpcPaths.vpcs);

    // Act
    await openActions(user, DEFAULT_VPC_ID);

    // Assert
    expect(screen.getByRole('menuitem', { name: /Delete VPC/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(
      screen.getByText(
        'Playground does not delete the default VPC: the EC2 launch form and other pages use it.',
      ),
    ).toBeInTheDocument();
  });

  it('should show the selected VPC in the split panel with its resource map', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [VPCS_API]: { body: { vpcs: [createVpcSummary()] } },
      [vpcApi(VPC_ID)]: { body: { vpc: createVpcDetail() } },
      [vpcApi(VPC_ID, '/resource-map')]: { body: { resourceMap: createResourceMap() } },
    });
    renderApp(vpcPaths.vpcs);

    // Act
    await user.click(await screen.findByRole('radio', { name: `Select ${VPC_ID}` }));

    // Assert
    expect(await screen.findByText(`${VPC_ID} / lc-vpc-a-app`)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /lc-vpc-a-public/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: `Open ${VPC_ID}` })).toHaveAttribute(
      'href',
      `/vpc/vpcs/${VPC_ID}`,
    );
  });

  it('should delete a VPC after the typed confirmation and list what goes with it', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockApi({
      [VPCS_API]: () => ({ body: { vpcs: isDeleted ? [] : [createVpcSummary()] } }),
      [vpcApi(VPC_ID)]: { body: { vpc: createVpcDetail() } },
      [vpcApi(VPC_ID, '/resource-map')]: { body: { resourceMap: createResourceMap() } },
      [`DELETE ${vpcApi(VPC_ID)}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(vpcPaths.vpcs);
    await openActions(user, VPC_ID);
    await user.click(screen.getByRole('menuitem', { name: 'Delete VPC' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('1 subnet')).toBeInTheDocument();
    expect(within(dialog).getByText('2 route tables')).toBeInTheDocument();
    expect(
      within(dialog).getByText('1 internet gateway (detached and deleted)'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('2 security groups')).toBeInTheDocument();
    expect(within(dialog).getByText('1 NAT gateway')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Elastic IPs page' })).toBeInTheDocument();

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Successfully deleted VPC ${VPC_ID}`)).toBeInTheDocument();
    const deletes = fetchMock.mock.calls.filter(
      ([, init]) => (init as RequestInit | undefined)?.method === 'DELETE',
    );
    expect(deletes.map(([input]) => String(input))).toEqual([vpcApi(VPC_ID)]);
  });

  it('should list the gateways, peering and flow logs a delete takes with it', async () => {
    // Arrange
    const user = userEvent.setup();
    const connection = (id: string, type: ResourceMapConnectionType) => ({
      id,
      name: null,
      type,
      state: null,
      serviceName: null,
    });
    mockApi({
      [VPCS_API]: { body: { vpcs: [createVpcSummary()] } },
      [vpcApi(VPC_ID)]: { body: { vpc: createVpcDetail() } },
      [vpcApi(VPC_ID, '/resource-map')]: {
        body: {
          resourceMap: createResourceMap({
            connections: [
              connection('eigw-0aaa', 'egress-only-internet-gateway'),
              connection('vgw-0aaa', 'virtual-private-gateway'),
              connection('pcx-0aaa', 'peering-connection'),
              connection('pcx-0bbb', 'peering-connection'),
              connection('tgw-0aaa', 'transit-gateway'),
            ],
            otherResources: createOtherResources({
              flowLogs: 3,
              instanceConnectEndpoints: 1,
              networkAcls: 2,
              encryptionControls: 1,
            }),
          }),
        },
      },
    });
    renderApp(vpcPaths.vpcs);

    // Act
    await openActions(user, VPC_ID);
    await user.click(screen.getByRole('menuitem', { name: 'Delete VPC' }));

    // Assert
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('1 egress-only internet gateway')).toBeInTheDocument();
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      '1 subnet',
      '2 route tables',
      '1 egress-only internet gateway',
      '2 network ACLs',
      '1 EC2 Instance Connect endpoint',
      '2 peering connections',
      '3 flow logs',
      '1 virtual private gateway (detached, not deleted)',
      '1 transit gateway attachment',
      '1 encryption control',
    ]);
  });

  it('should name what blocks the delete, and keep the API refusal in the dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const blocker = 'Terminate the instances in this VPC first: i-0aaa (web).';
    mockApi({
      [VPCS_API]: { body: { vpcs: [createVpcSummary()] } },
      [vpcApi(VPC_ID)]: { body: { vpc: createVpcDetail() } },
      [vpcApi(VPC_ID, '/resource-map')]: {
        body: {
          resourceMap: createResourceMap({ deletionBlockers: [blocker] }),
        },
      },
      [`DELETE ${vpcApi(VPC_ID)}`]: {
        status: 409,
        body: errorBody('DependencyViolation', blocker),
      },
    });
    renderApp(vpcPaths.vpcs);
    await openActions(user, VPC_ID);
    await user.click(screen.getByRole('menuitem', { name: 'Delete VPC' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(blocker)).toBeInTheDocument();

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await within(dialog).findByText(`Failed to delete VPC ${VPC_ID}`)).toBeInTheDocument();
    expect(within(dialog).getByText(blocker)).toBeInTheDocument();
  });

  it('should name what blocks the delete next to a failure that does not name it', async () => {
    // Arrange
    const user = userEvent.setup();
    const blocker = 'Delete the network interfaces in this VPC first: eni-0aaa.';
    const refusal = 'The subnet has dependencies. The VPC is still there.';
    const resourceMaps = [createResourceMap(), createResourceMap({ deletionBlockers: [blocker] })];
    mockApi({
      [VPCS_API]: { body: { vpcs: [createVpcSummary()] } },
      [vpcApi(VPC_ID)]: { body: { vpc: createVpcDetail() } },
      [vpcApi(VPC_ID, '/resource-map')]: () => ({
        body: {
          resourceMap: resourceMaps.length > 1 ? resourceMaps.shift() : resourceMaps[0],
        },
      }),
      [`DELETE ${vpcApi(VPC_ID)}`]: {
        status: 409,
        body: errorBody('DependencyViolation', refusal),
      },
    });
    renderApp(vpcPaths.vpcs);
    await openActions(user, VPC_ID);
    await user.click(screen.getByRole('menuitem', { name: 'Delete VPC' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await within(dialog).findByText(refusal)).toBeInTheDocument();
    expect(await within(dialog).findByText(blocker)).toBeInTheDocument();
  });
});
