import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createDhcpOptionSet } from '../dhcp-option-sets/dhcp-option-set-test-data';
import { createVpcSummary, VPC_ID, VPCS_API } from '../vpcs/vpc-test-data';

const VPC_NAME_API = `/api/vpc/names/${VPC_ID}`;
const TEAM_TAG = { key: 'team', value: 'network' };

describe('Name edited in a list', () => {
  it('should send the name without the other tags and show the new name', async () => {
    // Arrange
    const user = userEvent.setup();
    let vpc = createVpcSummary({
      name: 'old-name',
      tags: [{ key: 'Name', value: 'old-name' }, TEAM_TAG],
    });
    const fetchMock = mockApi({
      [VPCS_API]: () => ({ body: { vpcs: [vpc] } }),
      [`PUT ${VPC_NAME_API}`]: () => {
        vpc = { ...vpc, name: 'new-name' };
        return { status: 204 };
      },
    });
    renderApp('/vpc/vpcs');

    // Act
    await user.click(await screen.findByRole('button', { name: `Edit Name of ${VPC_ID}` }));
    const input = screen.getByRole('textbox', { name: 'Name' });
    await user.clear(input);
    await user.type(input, 'new-name');
    await user.click(screen.getByRole('button', { name: 'Save Name' }));

    // Assert
    expect(await screen.findByText('new-name')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', VPC_NAME_API)).toEqual([{ name: 'new-name' }]);
  });

  it.each(['Enter', 'the button'])(
    'should send nothing with %s while the field shows an error',
    async (submitWith) => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [VPCS_API]: { body: { vpcs: [createVpcSummary()] } },
        [`PUT ${VPC_NAME_API}`]: { status: 204 },
      });
      renderApp('/vpc/vpcs');
      await user.click(await screen.findByRole('button', { name: `Edit Name of ${VPC_ID}` }));
      const input = screen.getByRole('textbox', { name: 'Name' });
      await user.click(input);
      await user.paste('n'.repeat(257));

      // Act
      if (submitWith === 'Enter') await user.type(input, '{Enter}');
      else await user.click(screen.getByRole('button', { name: 'Save Name' }));

      // Assert
      expect(screen.getByRole('textbox', { name: 'Name' })).toBeInvalid();
      expect(getRequestBodies(fetchMock, 'PUT', VPC_NAME_API)).toEqual([]);
    },
  );

  it('should send nothing when the edit is confirmed without a change', async () => {
    // Arrange: a rename made elsewhere must not be undone
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [VPCS_API]: { body: { vpcs: [createVpcSummary()] } },
      [`PUT ${VPC_NAME_API}`]: { status: 204 },
    });
    renderApp('/vpc/vpcs');
    await user.click(await screen.findByRole('button', { name: `Edit Name of ${VPC_ID}` }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save Name' }));

    // Assert
    await waitFor(() =>
      expect(screen.queryByRole('textbox', { name: 'Name' })).not.toBeInTheDocument(),
    );
    expect(getRequestBodies(fetchMock, 'PUT', VPC_NAME_API)).toEqual([]);
  });

  it('should send an empty name when the name is cleared', async () => {
    // Arrange
    const user = userEvent.setup();
    const optionSet = createDhcpOptionSet({ name: 'old-name', tags: [TEAM_TAG] });
    const nameApi = `/api/vpc/names/${optionSet.dhcpOptionsId}`;
    const fetchMock = mockApi({
      '/api/vpc/dhcp-option-sets': { body: { dhcpOptionSets: [optionSet] } },
      [`PUT ${nameApi}`]: { status: 204 },
    });
    renderApp('/vpc/dhcp-option-sets');

    // Act
    await user.click(
      await screen.findByRole('button', { name: `Edit Name of ${optionSet.dhcpOptionsId}` }),
    );
    await user.clear(screen.getByRole('textbox', { name: 'Name' }));
    await user.click(screen.getByRole('button', { name: 'Save Name' }));

    // Assert
    expect(getRequestBodies(fetchMock, 'PUT', nameApi)).toEqual([{ name: '' }]);
  });

  it('should report a name that could not be saved and keep the editor open', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [VPCS_API]: { body: { vpcs: [createVpcSummary()] } },
      [`PUT ${VPC_NAME_API}`]: { status: 400, body: errorBody('InvalidID', 'not valid') },
    });
    renderApp('/vpc/vpcs');

    // Act
    await user.click(await screen.findByRole('button', { name: `Edit Name of ${VPC_ID}` }));
    await user.type(screen.getByRole('textbox', { name: 'Name' }), '-2');
    await user.click(screen.getByRole('button', { name: 'Save Name' }));

    // Assert
    expect(await screen.findByText('Failed to save the name')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeInTheDocument();
  });
});
