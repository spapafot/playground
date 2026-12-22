import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { vpcPaths } from '../vpc-paths';
import { createVpcDetail, ipv4Block, ipv6Block, VPC_ID, vpcApi } from './vpc-test-data';

const CIDR_BLOCKS_API = vpcApi(VPC_ID, '/cidr-blocks');
const PRIMARY = ipv4Block('10.200.0.0/16');
const SECONDARY = ipv4Block('10.201.0.0/16', {
  associationId: 'vpc-cidr-assoc-02',
  isPrimary: false,
});

describe('Edit CIDRs of a VPC', () => {
  it('should refuse a block that overlaps the VPC, then add a free one', async () => {
    // Arrange
    const user = userEvent.setup();
    let blocks = [PRIMARY];
    const fetchMock = mockApi({
      [vpcApi(VPC_ID)]: () => ({ body: { vpc: createVpcDetail({ ipv4CidrBlocks: blocks }) } }),
      [`POST ${CIDR_BLOCKS_API}`]: () => {
        blocks = [PRIMARY, SECONDARY];
        return {
          status: 201,
          body: {
            cidrBlock: { associationId: SECONDARY.associationId, cidrBlock: SECONDARY.cidrBlock },
          },
        };
      },
    });
    renderApp(vpcPaths.editVpcCidrs(VPC_ID));
    await user.click(await screen.findByRole('button', { name: 'Add new IPv4 CIDR' }));
    const field = screen.getByRole('textbox', { name: 'IPv4 CIDR block' });

    // Act and assert
    fireEvent.change(field, { target: { value: '10.200.128.0/20' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText(/overlaps 10\.200\.0\.0\/16/)).toBeInTheDocument();
    fireEvent.change(field, { target: { value: SECONDARY.cidrBlock } });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/10\.201\.0\.0\/16 was added/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CIDR_BLOCKS_API)).toEqual([
      { ipVersion: 'ipv4', cidrBlock: SECONDARY.cidrBlock },
    ]);
    const table = screen.getByRole('table', { name: 'IPv4 CIDRs' });
    expect(await within(table).findByText(SECONDARY.cidrBlock)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'IPv4 CIDR block' })).not.toBeInTheDocument();
  });

  it('should remove a secondary block but not the primary one', async () => {
    // Arrange
    const user = userEvent.setup();
    let blocks = [PRIMARY, SECONDARY];
    mockApi({
      [vpcApi(VPC_ID)]: () => ({ body: { vpc: createVpcDetail({ ipv4CidrBlocks: blocks }) } }),
      [`DELETE ${CIDR_BLOCKS_API}/${SECONDARY.associationId}`]: () => {
        blocks = [PRIMARY];
        return { status: 204 };
      },
    });
    renderApp(vpcPaths.editVpcCidrs(VPC_ID));

    // Act and assert
    expect(
      await screen.findByRole('button', { name: `Remove ${PRIMARY.cidrBlock}` }),
    ).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('button', { name: `Remove ${SECONDARY.cidrBlock}` }));
    expect(await screen.findByText(/10\.201\.0\.0\/16 was removed/)).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: `Remove ${SECONDARY.cidrBlock}` }),
      ).not.toBeInTheDocument(),
    );
  });

  it('should add an Amazon-provided IPv6 block and keep the page after a failure', async () => {
    // Arrange
    const user = userEvent.setup();
    let isRefused = true;
    const fetchMock = mockApi({
      [vpcApi(VPC_ID)]: {
        body: { vpc: createVpcDetail({ ipv6CidrBlocks: [ipv6Block('2600:1f00:4:f00::/56')] }) },
      },
      [`POST ${CIDR_BLOCKS_API}`]: () => {
        if (!isRefused) {
          return {
            status: 201,
            body: { cidrBlock: { associationId: 'a', cidrBlock: '2600:1f00:5::/56' } },
          };
        }
        isRefused = false;
        return { status: 400, body: errorBody('CidrLimitExceeded', 'Too many blocks') };
      },
    });
    renderApp(vpcPaths.editVpcCidrs(VPC_ID));

    // Act and assert
    await user.click(await screen.findByRole('button', { name: 'Add new IPv6 CIDR' }));
    expect(await screen.findByText('Too many blocks')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add new IPv6 CIDR' }));
    expect(await screen.findByText(/2600:1f00:5::\/56 was added/)).toBeInTheDocument();
    expect(screen.queryByText('Too many blocks')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CIDR_BLOCKS_API)).toEqual([
      { ipVersion: 'ipv6' },
      { ipVersion: 'ipv6' },
    ]);
  });

  it('should show the blocks on the CIDRs tab and return to it', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [vpcApi(VPC_ID)]: { body: { vpc: createVpcDetail({ ipv4CidrBlocks: [PRIMARY] }) } },
    });
    renderApp(vpcPaths.vpc(VPC_ID, 'cidrs'));

    // Act and assert
    await user.click(await screen.findByRole('button', { name: 'Edit CIDRs' }));
    await user.click(await screen.findByRole('button', { name: 'Close' }));
    expect(await screen.findByRole('tab', { name: 'CIDRs' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('No IPv6 CIDRs')).toBeInTheDocument();
  });
});
