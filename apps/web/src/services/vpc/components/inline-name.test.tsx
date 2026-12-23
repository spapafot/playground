import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createDhcpOptionSet } from '../dhcp-option-sets/dhcp-option-set-test-data';
import { createVpcSummary, VPC_ID, VPCS_API } from '../vpcs/vpc-test-data';

const VPC_TAGS_API = `/api/ec2/tags/${VPC_ID}`;
const TEAM_TAG = { key: 'team', value: 'network' };
const NEW_TAG = { key: 'stage', value: 'test' };

describe('Name edited in a list', () => {
  it('should save the Name tag next to the other tags and show the new name', async () => {
    // Arrange
    const user = userEvent.setup();
    let vpc = createVpcSummary({
      name: 'old-name',
      tags: [{ key: 'Name', value: 'old-name' }, TEAM_TAG],
    });
    const fetchMock = mockApi({
      [VPCS_API]: () => ({ body: { vpcs: [vpc] } }),
      // A tag was added elsewhere since the list loaded
      [VPC_TAGS_API]: { body: { tags: [...vpc.tags, NEW_TAG] } },
      [`PUT ${VPC_TAGS_API}`]: () => {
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
    expect(getRequestBodies(fetchMock, 'PUT', VPC_TAGS_API)).toEqual([
      { tags: [TEAM_TAG, NEW_TAG, { key: 'Name', value: 'new-name' }] },
    ]);
  });

  it('should remove the Name tag when the name is cleared', async () => {
    // Arrange
    const user = userEvent.setup();
    const optionSet = createDhcpOptionSet({ name: 'old-name', tags: [TEAM_TAG] });
    const tagsApi = `/api/ec2/tags/${optionSet.dhcpOptionsId}`;
    const fetchMock = mockApi({
      '/api/vpc/dhcp-option-sets': { body: { dhcpOptionSets: [optionSet] } },
      [tagsApi]: { body: { tags: [{ key: 'Name', value: 'old-name' }, TEAM_TAG] } },
      [`PUT ${tagsApi}`]: { status: 204 },
    });
    renderApp('/vpc/dhcp-option-sets');

    // Act
    await user.click(
      await screen.findByRole('button', { name: `Edit Name of ${optionSet.dhcpOptionsId}` }),
    );
    await user.clear(screen.getByRole('textbox', { name: 'Name' }));
    await user.click(screen.getByRole('button', { name: 'Save Name' }));

    // Assert
    expect(getRequestBodies(fetchMock, 'PUT', tagsApi)).toEqual([{ tags: [TEAM_TAG] }]);
  });

  it('should report a name that could not be saved and keep the editor open', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [VPCS_API]: { body: { vpcs: [createVpcSummary()] } },
      [VPC_TAGS_API]: { body: { tags: [] } },
      [`PUT ${VPC_TAGS_API}`]: { status: 400, body: errorBody('InvalidID', 'not valid') },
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
