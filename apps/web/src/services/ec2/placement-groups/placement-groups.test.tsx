import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { createInstanceSummary } from '../instances/instances-test-data';
import { changeSeenByListFirst } from '../row-loss-test-utils';
import type { PlacementGroupSummary } from './placement-group-types';

const API = '/api/ec2/placement-groups';

const partitionGroup: PlacementGroupSummary = {
  groupName: 'hpc',
  groupId: 'pg-0000000000000000a',
  strategy: 'partition',
  partitionCount: 3,
  spreadLevel: null,
  parentGroupId: null,
  state: 'available',
  groupArn: 'arn:aws:ec2:us-east-1:000000000000:placement-group/hpc',
  tags: [{ key: 'team', value: 'research' }],
};

describe('Placement groups', () => {
  it('should list the groups with their strategy details and tags', async () => {
    // Arrange
    mockApi({ [API]: { body: { placementGroups: [partitionGroup] } } });

    // Act
    renderApp(ec2Paths.placementGroups);

    // Assert
    const row = within((await screen.findByText('hpc')).closest('tr') as HTMLElement);
    expect(row.getByText('partition')).toBeInTheDocument();
    expect(row.getByText('3')).toBeInTheDocument();
    expect(row.getByText('Available')).toBeInTheDocument();
    expect(row.getByText('team = research')).toBeInTheDocument();
  });

  it('should delete the selected group after confirming', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockApi({
      [API]: () => ({ body: { placementGroups: isDeleted ? [] : [partitionGroup] } }),
      [`DELETE ${API}/hpc`]: changeSeenByListFirst(() => {
        isDeleted = true;
      }),
    });
    renderApp(ec2Paths.placementGroups);
    await user.click(await screen.findByRole('radio', { name: 'Select hpc' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete placement group' }));

    // Act
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }),
    );

    // Assert
    expect(await screen.findByText('Successfully deleted placement group hpc')).toBeInTheDocument();
    expect(await screen.findByText('No placement groups')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${API}/hpc`)).toHaveLength(1);
  });

  it('should name the instances that keep the group from being deleted', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [API]: { body: { placementGroups: [partitionGroup] } },
      '/api/ec2/instances': {
        body: {
          instances: [
            createInstanceSummary({ instanceId: 'i-0a', name: 'db', placementGroupName: 'hpc' }),
            createInstanceSummary({
              instanceId: 'i-0b',
              name: 'gone',
              placementGroupName: 'hpc',
              state: 'terminated',
            }),
            createInstanceSummary({ instanceId: 'i-0c', name: 'other' }),
          ],
        },
      },
    });
    renderApp(ec2Paths.placementGroups);
    await user.click(await screen.findByRole('radio', { name: 'Select hpc' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Act
    await user.click(screen.getByRole('menuitem', { name: 'Delete placement group' }));

    // Assert
    const dialog = within(await screen.findByRole('dialog'));
    expect(
      await dialog.findByText(
        /^Instances use this placement group: i-0a \(db\)\. EC2 only deletes it after you move/,
      ),
    ).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Delete' })).toBeDisabled();
  });

  it('should offer the delete once the last instance of the group is terminated elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    let state = 'running';
    mockApi({
      [API]: { body: { placementGroups: [partitionGroup] } },
      '/api/ec2/instances': () => ({
        body: { instances: [createInstanceSummary({ placementGroupName: 'hpc', state })] },
      }),
    });
    renderApp(ec2Paths.placementGroups);
    await user.click(await screen.findByRole('radio', { name: 'Select hpc' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete placement group' }));
    const dialog = within(await screen.findByRole('dialog'));
    await dialog.findByText(/^Instances use this placement group/);

    // Act
    state = 'terminated';

    // Assert
    await waitFor(() => expect(dialog.getByRole('button', { name: 'Delete' })).toBeEnabled(), {
      timeout: 3000,
    });
    expect(dialog.queryByText(/^Instances use this placement group/)).not.toBeInTheDocument();
  });

  it('should create a partition group with the chosen number of partitions', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${API}`]: {
        status: 201,
        body: { placementGroup: { groupName: 'hpc', groupId: 'pg-0000000000000000a' } },
      },
      [API]: { body: { placementGroups: [partitionGroup] } },
    });
    renderApp(ec2Paths.createPlacementGroup);
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'hpc');
    await user.click(screen.getByRole('radio', { name: /^Partition/ }));
    await user.click(screen.getByRole('button', { name: /Number of partitions/ }));
    await user.click(await screen.findByRole('option', { name: '5' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create group' }));

    // Assert
    expect(await screen.findByText('Successfully created placement group hpc')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([
      { groupName: 'hpc', strategy: 'partition', partitionCount: 5, tags: [] },
    ]);
  });

  it('should create a cluster group under a precision time group', async () => {
    // Arrange
    const user = userEvent.setup();
    const precisionGroup: PlacementGroupSummary = {
      ...partitionGroup,
      groupName: 'clocks',
      groupId: 'pg-0000000000000000b',
      strategy: 'precision-time',
      partitionCount: null,
    };
    const fetchMock = mockApi({
      [API]: { body: { placementGroups: [partitionGroup, precisionGroup] } },
      [`POST ${API}`]: {
        status: 201,
        body: { placementGroup: { groupName: 'web', groupId: 'pg-0000000000000000c' } },
      },
    });
    renderApp(ec2Paths.createPlacementGroup);
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'web');
    await user.click(screen.getByRole('radio', { name: 'Cluster' }));
    await user.click(screen.getByRole('button', { name: /Parent placement group/ }));
    expect(screen.queryByRole('option', { name: /hpc/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /clocks/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create group' }));

    // Assert
    expect(await screen.findByText('Successfully created placement group web')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([
      {
        groupName: 'web',
        strategy: 'cluster',
        parentGroupId: precisionGroup.groupId,
        tags: [],
      },
    ]);
  });

  it('should ask for a strategy, as none is preselected', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp(ec2Paths.createPlacementGroup);
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'hpc');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create group' }));

    // Assert
    expect(await screen.findByText('Choose a placement strategy.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([]);
  });
});
