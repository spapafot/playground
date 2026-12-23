import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { expectErrorInDialog } from '../components/ec2-component-test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  GROUP_NAME,
  GROUPS_PATH,
  OTHER_INSTANCE_ID,
  TEMPLATE_NAME,
  VERSIONS_PATH,
  group,
  groupApiPath,
  groupInstance,
  templateVersion,
} from './asg-test-data';

async function selectGroup(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(await screen.findByRole('radio', { name: GROUP_NAME }));
}

describe('AutoScalingGroupListPage', () => {
  it('should list the groups with their template, capacity and zones', async () => {
    // Arrange
    mockApi({ [GROUPS_PATH]: { body: { autoScalingGroups: [group()] } } });

    // Act
    renderApp(ec2Paths.autoScalingGroups);

    // Assert
    const link = await screen.findByRole('link', { name: GROUP_NAME });
    expect(screen.getByRole('heading', { name: /Auto Scaling groups/ })).toHaveTextContent('(1)');
    const row = link.closest('tr') as HTMLElement;
    expect(
      within(row).getByRole('link', { name: `${TEMPLATE_NAME} | Version Default` }),
    ).toBeInTheDocument();
    expect(within(row).getByText('us-east-1a, us-east-1b')).toBeInTheDocument();
    expect(
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(expect.arrayContaining(['1', '2', '-']));
  });

  it('should tell a mixed instances policy from a launch template', async () => {
    // Arrange
    const mixedInstancesPolicy = {
      instanceTypes: ['t3.small'],
      onDemandBaseCapacity: 0,
      onDemandPercentageAboveBaseCapacity: 100,
      spotAllocationStrategy: null,
    };
    mockApi({
      [GROUPS_PATH]: {
        body: { autoScalingGroups: [group(), group({ name: 'mixed', mixedInstancesPolicy })] },
      },
    });

    // Act
    renderApp(ec2Paths.autoScalingGroups);

    // Assert
    const row = (await screen.findByRole('link', { name: 'mixed' })).closest('tr');
    expect(within(row as HTMLElement).getByText('Mixed instances policy')).toBeInTheDocument();
    expect(screen.getAllByText('Mixed instances policy')).toHaveLength(1);
  });

  it('should show a group that is still launching as updating its capacity', async () => {
    // Arrange
    mockApi({
      [GROUPS_PATH]: {
        body: {
          autoScalingGroups: [
            group({
              desiredCapacity: 2,
              instances: [
                groupInstance(),
                groupInstance({
                  instanceId: OTHER_INSTANCE_ID,
                  lifecycleState: 'Pending',
                  ec2State: 'pending',
                }),
              ],
            }),
          ],
        },
      },
    });

    // Act
    renderApp(ec2Paths.autoScalingGroups);

    // Assert
    expect(await screen.findByText('Updating capacity...')).toBeInTheDocument();
  });

  it('should show the empty state with the create button', async () => {
    // Arrange
    mockApi({ [GROUPS_PATH]: { body: { autoScalingGroups: [] } } });

    // Act
    renderApp(ec2Paths.autoScalingGroups);

    // Assert
    expect(await screen.findByText('No Auto Scaling groups')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Create Auto Scaling group' })).toHaveLength(2);
  });

  it('should delete the selected group after the typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockApi({
      [GROUPS_PATH]: () => ({ body: { autoScalingGroups: isDeleted ? [] : [group()] } }),
      [VERSIONS_PATH]: lateRoute({ body: { versions: [templateVersion()] } }),
      [`DELETE ${groupApiPath()}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(ec2Paths.autoScalingGroups);
    await selectGroup(user);
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog');
    const warning = within(dialog).queryByText(/Deleting the group terminates/)?.textContent;

    // Act
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Successfully deleted Auto Scaling group ${GROUP_NAME}.`),
    ).toBeVisible();
    expect(warning).toBe('Deleting the group terminates its 1 instance.');
    expect(getRequestBodies(fetchMock, 'DELETE', groupApiPath())).toHaveLength(1);
  });

  it('should refuse a min above the desired capacity, then update the group size', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [GROUPS_PATH]: { body: { autoScalingGroups: [group()] } },
      [VERSIONS_PATH]: { body: { versions: [templateVersion()] } },
      [`PATCH ${groupApiPath()}`]: { status: 204 },
    });
    renderApp(ec2Paths.autoScalingGroups);
    await selectGroup(user);
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit group size' });
    const desired = within(dialog).getByRole('spinbutton', { name: 'Desired capacity' });
    const min = within(dialog).getByRole('spinbutton', { name: 'Min desired capacity' });

    // Act
    await user.clear(min);
    await user.type(min, '3');
    await user.click(within(dialog).getByRole('button', { name: 'Update' }));
    const errorShown =
      within(dialog).queryByText(
        'Min desired capacity must be equal or less than desired capacity.',
      ) !== null;
    await user.clear(min);
    await user.type(min, '0');
    await user.clear(desired);
    await user.type(desired, '2');
    await user.click(within(dialog).getByRole('button', { name: 'Update' }));

    // Assert
    expect(errorShown).toBe(true);
    expect(
      await screen.findByText(`Successfully updated Auto Scaling group ${GROUP_NAME}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', groupApiPath())).toEqual([
      { desiredCapacity: 2, minSize: 0 },
    ]);
  });

  it('should say in the dialog why the group size was refused', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'Desired capacity must be at most the max size.';
    mockApi({
      [GROUPS_PATH]: { body: { autoScalingGroups: [group()] } },
      [VERSIONS_PATH]: { body: { versions: [templateVersion()] } },
      [`PATCH ${groupApiPath()}`]: { status: 400, body: errorBody('ValidationError', message) },
    });
    renderApp(ec2Paths.autoScalingGroups);
    await selectGroup(user);
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }));

    // Act
    await user.click(
      within(screen.getByRole('dialog', { name: 'Edit group size' })).getByRole('button', {
        name: 'Update',
      }),
    );

    // Assert
    await expectErrorInDialog('Edit group size', {
      header: `Failed to update Auto Scaling group ${GROUP_NAME}`,
      message,
    });
  });
});
