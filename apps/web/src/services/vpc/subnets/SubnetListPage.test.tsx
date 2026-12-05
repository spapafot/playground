import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { vpcPaths } from '../vpc-paths';
import { subnetsFilteredPath } from './subnet-format';
import {
  createSubnet,
  DEFAULT_SUBNET,
  DEFAULT_SUBNET_ID,
  SUBNET_ID,
  SUBNETS_API,
} from './subnet-test-data';

function rowOf(subnetId: string): HTMLElement {
  const row = screen.getByRole('link', { name: subnetId }).closest('tr');
  if (!row) throw new Error(`No row for ${subnetId}`);
  return row;
}

describe('SubnetListPage', () => {
  it('should show the captured columns with VPC and route table names and internet access', async () => {
    // Arrange
    mockApi({ [SUBNETS_API]: { body: { subnets: [createSubnet(), DEFAULT_SUBNET] } } });

    // Act
    renderApp(vpcPaths.subnets);

    // Assert
    await screen.findByRole('link', { name: SUBNET_ID });
    const row = within(rowOf(SUBNET_ID));
    expect(row.getByRole('link', { name: 'vpc-0app | app-vpc' })).toHaveAttribute(
      'href',
      '/vpc/vpcs/vpc-0app',
    );
    expect(row.getByRole('link', { name: 'rtb-0public | public' })).toHaveAttribute(
      'href',
      '/vpc/route-tables/rtb-0public',
    );
    expect(row.getByText('use1-az1 (us-east-1a)')).toBeInTheDocument();
    expect(row.getByText('Yes (public)')).toBeInTheDocument();
    expect(row.getByText('Off')).toBeInTheDocument();
    expect(row.getByText('251')).toBeInTheDocument();
    expect(within(rowOf(DEFAULT_SUBNET_ID)).getByRole('link', { name: 'rtb-0main' })).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name: /Subnets/ })).toHaveTextContent('(2)');
    expect(screen.getByPlaceholderText('Find subnets by attribute or tag')).toBeVisible();
  });

  it('should disable Delete subnet for a default subnet with the reason', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [SUBNETS_API]: { body: { subnets: [DEFAULT_SUBNET] } } });
    renderApp(vpcPaths.subnets);
    await user.click(await screen.findByRole('checkbox', { name: `Select ${DEFAULT_SUBNET_ID}` }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(screen.getByRole('menuitem', { name: /Delete subnet/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByText('Playground does not delete default subnets.')).toBeInTheDocument();
  });

  it('should need exactly one subnet for the single-subnet actions', async () => {
    // Arrange
    const user = userEvent.setup();
    const other = createSubnet({ subnetId: 'subnet-0other', name: 'other' });
    mockApi({ [SUBNETS_API]: { body: { subnets: [createSubnet(), other] } } });
    renderApp(vpcPaths.subnets);
    await user.click(await screen.findByRole('checkbox', { name: `Select ${SUBNET_ID}` }));
    await user.click(screen.getByRole('checkbox', { name: 'Select subnet-0other' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(screen.getByRole('menuitem', { name: /Edit subnet settings/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: 'Delete subnet' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should keep the dialog open with the reason when a subnet has dependencies', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [SUBNETS_API]: { body: { subnets: [createSubnet()] } },
      [`DELETE ${SUBNETS_API}/${SUBNET_ID}`]: {
        status: 409,
        body: errorBody('DependencyViolation', `The subnet '${SUBNET_ID}' has dependencies`),
      },
    });
    renderApp(vpcPaths.subnets);
    await user.click(await screen.findByRole('checkbox', { name: `Select ${SUBNET_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete subnet' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await within(dialog).findByText(`Failed to delete subnet ${SUBNET_ID}`),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(`The subnet '${SUBNET_ID}' has dependencies`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${SUBNETS_API}/${SUBNET_ID}`)).toHaveLength(1);
  });

  it('should delete the subnet and show the success flash', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [SUBNETS_API]: { body: { subnets: [createSubnet()] } },
      [`DELETE ${SUBNETS_API}/${SUBNET_ID}`]: { status: 204 },
    });
    renderApp(vpcPaths.subnets);
    await user.click(await screen.findByRole('checkbox', { name: `Select ${SUBNET_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete subnet' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Successfully deleted subnet ${SUBNET_ID}`)).toBeInTheDocument();
  });

  it('should show only the subnets named in the URL when opened from Create subnet', async () => {
    // Arrange
    const created = [
      createSubnet({ subnetId: 'subnet-0new1' }),
      createSubnet({ subnetId: 'subnet-0new2' }),
    ];
    mockApi({ [SUBNETS_API]: { body: { subnets: [DEFAULT_SUBNET, ...created] } } });

    // Act
    renderApp(subnetsFilteredPath(['subnet-0new1', 'subnet-0new2']));

    // Assert
    expect(await screen.findByRole('link', { name: 'subnet-0new1' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'subnet-0new2' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: DEFAULT_SUBNET_ID })).not.toBeInTheDocument();
  });

  it('should show the empty state with Create subnet', async () => {
    // Arrange
    mockApi({ [SUBNETS_API]: { body: { subnets: [] } } });

    // Act
    renderApp(vpcPaths.subnets);

    // Assert
    expect(await screen.findByText('No subnets')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Create subnet' })).toHaveLength(2);
  });
});
