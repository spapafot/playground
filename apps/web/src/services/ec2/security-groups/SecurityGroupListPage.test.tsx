import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { changeSeenByListFirst } from '../row-loss-test-utils';
import {
  createGroup,
  GROUP_ID,
  OTHER_GROUP_ID,
  SECURITY_GROUPS_API,
  VPC_ID,
} from './security-group-test-data';

const defaultGroup = createGroup({
  groupId: OTHER_GROUP_ID,
  groupName: 'default',
  name: null,
  description: 'default VPC security group',
  inboundRuleCount: 1,
  tags: [],
});

function rowOf(text: string): HTMLElement {
  const row = screen.getByRole('link', { name: text }).closest('tr');
  if (!row) throw new Error(`No row for ${text}`);
  return row;
}

describe('SecurityGroupListPage', () => {
  it('should list the groups with their names and permission entries', async () => {
    // Arrange
    mockApi({ [SECURITY_GROUPS_API]: { body: { securityGroups: [createGroup(), defaultGroup] } } });

    // Act
    renderApp(ec2Paths.securityGroups);

    // Assert
    expect(await screen.findByRole('link', { name: GROUP_ID })).toHaveAttribute(
      'href',
      `/ec2/security-groups/${GROUP_ID}`,
    );
    const webRow = within(rowOf(GROUP_ID));
    expect(webRow.getByText('web tier')).toBeInTheDocument();
    expect(webRow.getByText('2 Permission entries')).toBeInTheDocument();
    expect(within(rowOf(OTHER_GROUP_ID)).getAllByText('1 Permission entry')).toHaveLength(2);
    expect(screen.getByRole('heading', { level: 1, name: /Security Groups/ })).toHaveTextContent(
      '(2)',
    );
    expect(screen.getByPlaceholderText('Find security groups by attribute or tag')).toBeVisible();
  });

  it('should link the VPC ID to the VPC page', async () => {
    // Arrange
    mockApi({ [SECURITY_GROUPS_API]: { body: { securityGroups: [createGroup()] } } });

    // Act
    renderApp(ec2Paths.securityGroups);

    // Assert
    await screen.findByRole('link', { name: GROUP_ID });
    expect(within(rowOf(GROUP_ID)).getByRole('link', { name: VPC_ID })).toHaveAttribute(
      'href',
      `/vpc/vpcs/${VPC_ID}`,
    );
  });

  it('should delete the selected group after the typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockApi({
      [SECURITY_GROUPS_API]: () => ({ body: { securityGroups: isDeleted ? [] : [createGroup()] } }),
      [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: { body: { securityGroup: createGroup() } },
      [`DELETE ${SECURITY_GROUPS_API}/${GROUP_ID}`]: changeSeenByListFirst(() => {
        isDeleted = true;
      }),
    });
    renderApp(ec2Paths.securityGroups);
    await user.click(await screen.findByRole('checkbox', { name: `Select ${GROUP_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete security groups' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Successfully deleted security group ${GROUP_ID}`),
    ).toBeInTheDocument();
    expect(await screen.findByText('No security groups')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const deletes = fetchMock.mock.calls.filter(
      ([, init]) => (init as RequestInit | undefined)?.method === 'DELETE',
    );
    expect(deletes.map(([input]) => String(input))).toEqual([`${SECURITY_GROUPS_API}/${GROUP_ID}`]);
  });

  it('should show the emulator message when the group is in use', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [SECURITY_GROUPS_API]: { body: { securityGroups: [createGroup()] } },
      [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: { body: { securityGroup: createGroup() } },
      [`DELETE ${SECURITY_GROUPS_API}/${GROUP_ID}`]: {
        status: 409,
        body: errorBody('DependencyViolation', `resource ${GROUP_ID} has a dependent object`),
      },
    });
    renderApp(ec2Paths.securityGroups);
    await user.click(await screen.findByRole('checkbox', { name: `Select ${GROUP_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete security groups' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Failed to delete security group ${GROUP_ID}`),
    ).toBeInTheDocument();
    expect(screen.getByText(`resource ${GROUP_ID} has a dependent object`)).toBeInTheDocument();
  });

  it('should keep the single-group actions disabled without a selection', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [SECURITY_GROUPS_API]: { body: { securityGroups: [createGroup()] } } });
    renderApp(ec2Paths.securityGroups);
    await screen.findByRole('link', { name: GROUP_ID });

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(screen.getByRole('menuitem', { name: 'Edit inbound rules' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: 'Delete security groups' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should show the empty state with Create security group', async () => {
    // Arrange
    mockApi({ [SECURITY_GROUPS_API]: { body: { securityGroups: [] } } });

    // Act
    renderApp(ec2Paths.securityGroups);

    // Assert
    expect(await screen.findByText('No security groups')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Create security group' })).toHaveLength(2);
  });
});
