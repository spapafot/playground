import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  GROUP_NAME,
  GROUPS_PATH,
  INSTANCE_ID,
  LAUNCH_TEMPLATES_PATH,
  OTHER_INSTANCE_ID,
  TEMPLATE_ID,
  VERSIONS_PATH,
  group,
  groupApiPath,
  groupInstance,
  launchTemplate,
  lifecycleHook,
  instanceRefresh,
  templateVersion,
  warmPool,
} from './asg-test-data';
import { isGroupUpdating } from './auto-scaling-groups-queries';

const INSTANCES_PATH = `${groupApiPath()}/instances`;
const HOOKS_PATH = `${groupApiPath()}/lifecycle-hooks`;
const WARM_POOL_PATH = `${groupApiPath()}/warm-pool`;
const REFRESHES_PATH = `${groupApiPath()}/instance-refreshes`;
const FREE_INSTANCE_ID = 'i-0000000000000000f';

type User = ReturnType<typeof userEvent.setup>;

interface MockOptions {
  overrides?: Parameters<typeof group>[0];
  pool?: ReturnType<typeof warmPool> | null;
  refreshes?: Array<ReturnType<typeof instanceRefresh>>;
  extraRoutes?: Parameters<typeof mockApi>[0];
}

function ec2Instance(instanceId: string, availabilityZone: string, state = 'running') {
  return { instanceId, name: null, state, availabilityZone, tags: [] };
}

function mockGroup({
  overrides = {},
  pool = null,
  refreshes = [],
  extraRoutes = {},
}: MockOptions = {}) {
  const current = group(overrides);
  return mockApi({
    [groupApiPath()]: { body: { autoScalingGroup: current } },
    [GROUPS_PATH]: { body: { autoScalingGroups: [current] } },
    [LAUNCH_TEMPLATES_PATH]: { body: { launchTemplates: [launchTemplate()] } },
    [VERSIONS_PATH]: {
      body: {
        versions: [templateVersion({ versionNumber: 2, defaultVersion: false }), templateVersion()],
      },
    },
    '/api/ec2/instances': {
      body: {
        instances: [
          ec2Instance(INSTANCE_ID, 'us-east-1a'),
          ec2Instance(FREE_INSTANCE_ID, 'us-east-1b'),
          ec2Instance('i-0000000000000001a', 'us-east-1f'),
          ec2Instance('i-0000000000000001b', 'us-east-1a', 'stopped'),
        ],
      },
    },
    [HOOKS_PATH]: { body: { lifecycleHooks: [lifecycleHook()] } },
    [`POST ${HOOKS_PATH}`]: { status: 201, body: { lifecycleHook: { name: 'drain' } } },
    [`PUT ${HOOKS_PATH}/prepare`]: { status: 204 },
    [`DELETE ${HOOKS_PATH}/prepare`]: { status: 204 },
    [WARM_POOL_PATH]: { body: { warmPool: pool } },
    [`POST ${WARM_POOL_PATH}`]: { status: 201, body: { warmPool: warmPool() } },
    [`PATCH ${WARM_POOL_PATH}`]: { status: 204 },
    [`PATCH ${HOOKS_PATH}/prepare`]: { status: 204 },
    [`DELETE ${WARM_POOL_PATH}`]: { status: 204 },
    [REFRESHES_PATH]: { body: { instanceRefreshes: refreshes } },
    [`POST ${REFRESHES_PATH}`]: { status: 201, body: { instanceRefreshId: 'r-2' } },
    [`POST ${REFRESHES_PATH}/cancel`]: { status: 204 },
    [`POST ${INSTANCES_PATH}/attach`]: { status: 204 },
    [`POST ${INSTANCES_PATH}/detach`]: { status: 204 },
    [`POST ${INSTANCES_PATH}/exit-standby`]: { status: 204 },
    [`PUT ${INSTANCES_PATH}/scale-in-protection`]: { status: 204 },
    ...extraRoutes,
  });
}

async function openTab(user: User, name = 'Instance management'): Promise<void> {
  renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
  await user.click(await screen.findByRole('tab', { name }));
}

/** The Actions menu of the table whose heading starts with the title. */
async function chooseAction(user: User, menuIndex: number, action: string): Promise<void> {
  const menu = screen.getAllByRole('button', { name: 'Actions' })[menuIndex] as HTMLElement;
  await user.click(menu);
  await user.click(await screen.findByRole('menuitem', { name: action }));
}

const INSTANCES_MENU = 0;
const HOOKS_MENU = 1;

describe('isGroupUpdating', () => {
  it('should not wait for an instance in standby', () => {
    const settled = group({
      desiredCapacity: 1,
      instances: [
        groupInstance(),
        groupInstance({ instanceId: OTHER_INSTANCE_ID, lifecycleState: 'Standby' }),
      ],
    });

    expect(isGroupUpdating(settled)).toBe(false);
  });
});

describe('instances of a group', () => {
  it('should detach an instance and lower the desired capacity', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    await openTab(user);
    await user.click(await screen.findByRole('checkbox', { name: `Select ${INSTANCE_ID}` }));
    await chooseAction(user, INSTANCES_MENU, 'Detach');
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText('The desired capacity goes down by 1.')).toBeInTheDocument();
    expect(dialog.getByText(/keeps running, outside the group/)).toBeInTheDocument();

    // Act
    await user.click(dialog.getByRole('button', { name: 'Detach' }));

    // Assert
    expect(await screen.findByText(`Successfully detached: ${INSTANCE_ID}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${INSTANCES_PATH}/detach`)).toEqual([
      { instanceIds: [INSTANCE_ID], decrementDesiredCapacity: true },
    ]);
  });

  it('should keep the desired capacity when it detaches an instance in standby', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({
      overrides: {
        desiredCapacity: 1,
        instances: [
          groupInstance({ lifecycleState: 'Standby' }),
          groupInstance({ instanceId: OTHER_INSTANCE_ID }),
        ],
      },
    });
    await openTab(user);
    await user.click(await screen.findByRole('checkbox', { name: `Select ${INSTANCE_ID}` }));
    await chooseAction(user, INSTANCES_MENU, 'Detach');
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/do not count in the desired capacity/)).toBeInTheDocument();
    expect(dialog.queryByRole('checkbox')).not.toBeInTheDocument();

    // Act
    await user.click(dialog.getByRole('button', { name: 'Detach' }));

    // Assert
    expect(await screen.findByText(`Successfully detached: ${INSTANCE_ID}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${INSTANCES_PATH}/detach`)).toEqual([
      { instanceIds: [INSTANCE_ID], decrementDesiredCapacity: false },
    ]);
  });

  it('should lower the desired capacity only by the instances that are not in standby', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup({
      overrides: {
        desiredCapacity: 1,
        instances: [
          groupInstance({ lifecycleState: 'Standby' }),
          groupInstance({ instanceId: OTHER_INSTANCE_ID }),
        ],
      },
    });
    await openTab(user);
    await user.click(await screen.findByRole('checkbox', { name: 'Select all instances' }));

    // Act
    await chooseAction(user, INSTANCES_MENU, 'Detach');

    // Assert
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText('The desired capacity goes down by 1.')).toBeInTheDocument();
    expect(dialog.getByText(/do not count in the desired capacity/)).toBeInTheDocument();
  });

  it('should return an instance from standby', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({
      overrides: { desiredCapacity: 0, instances: [groupInstance({ lifecycleState: 'Standby' })] },
    });
    await openTab(user);
    await user.click(await screen.findByRole('checkbox', { name: `Select ${INSTANCE_ID}` }));

    // Act
    await chooseAction(user, INSTANCES_MENU, 'Set to InService');

    // Assert
    expect(await screen.findByText(`Successfully set to InService: ${INSTANCE_ID}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${INSTANCES_PATH}/exit-standby`)).toEqual([
      { instanceIds: [INSTANCE_ID] },
    ]);
  });

  it('should protect an instance from scale in', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    await openTab(user);
    await user.click(await screen.findByRole('checkbox', { name: `Select ${INSTANCE_ID}` }));

    // Act
    await chooseAction(user, INSTANCES_MENU, 'Set scale-in protection');

    // Assert
    expect(
      await screen.findByText(`Successfully set scale-in protection: ${INSTANCE_ID}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${INSTANCES_PATH}/scale-in-protection`)).toEqual([
      { instanceIds: [INSTANCE_ID], protected: true },
    ]);
  });

  it('should offer only running instances outside a group and in its zones', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    await openTab(user);
    await user.click(await screen.findByRole('button', { name: 'Attach instances' }));
    const dialog = within(screen.getByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('button', { name: /^Instances/ }));
    const options = await screen.findAllByRole('option');
    await user.click(screen.getByRole('option', { name: new RegExp(FREE_INSTANCE_ID) }));
    await user.click(dialog.getByRole('button', { name: 'Attach' }));

    // Assert
    expect(options).toHaveLength(1);
    expect(
      await screen.findByText(
        `Successfully attached 1 instance to Auto Scaling group ${GROUP_NAME}.`,
      ),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${INSTANCES_PATH}/attach`)).toEqual([
      { instanceIds: [FREE_INSTANCE_ID] },
    ]);
  });

  it('should show a chosen instance that is gone, so that it can be removed', async () => {
    // Arrange
    const user = userEvent.setup();
    let isGone = false;
    mockGroup({
      extraRoutes: {
        '/api/ec2/instances': () => ({
          body: { instances: isGone ? [] : [ec2Instance(FREE_INSTANCE_ID, 'us-east-1b')] },
        }),
        [`POST ${INSTANCES_PATH}/attach`]: () => {
          isGone = true;
          return { status: 400, body: errorBody('ValidationError', 'The instance is gone.') };
        },
      },
    });
    await openTab(user);
    await user.click(await screen.findByRole('button', { name: 'Attach instances' }));
    const dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: /^Instances/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(FREE_INSTANCE_ID) }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Attach' }));
    await user.click(dialog.getByRole('button', { name: /^Instances/ }));
    await waitFor(() => expect(screen.queryByRole('option')).not.toBeInTheDocument());

    // Assert
    await user.click(dialog.getByRole('button', { name: `Remove ${FREE_INSTANCE_ID}` }));
    await user.click(dialog.getByRole('button', { name: 'Attach' }));
    expect(dialog.getByText('Choose at least one instance.')).toBeInTheDocument();
  });

  it('should not attach an instance to a full group', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({ overrides: { maxSize: 1 } });
    await openTab(user);
    await user.click(await screen.findByRole('button', { name: 'Attach instances' }));
    const dialog = within(screen.getByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('button', { name: /^Instances/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(FREE_INSTANCE_ID) }));
    await user.click(dialog.getByRole('button', { name: 'Attach' }));

    // Assert
    expect(dialog.getByText(/The group has room for 0 instances/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${INSTANCES_PATH}/attach`)).toHaveLength(0);
  });
});

describe('lifecycle hooks', () => {
  it('should create a hook for terminations', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    await openTab(user);
    await user.click(await screen.findByRole('button', { name: 'Create lifecycle hook' }));
    const dialog = within(screen.getByRole('dialog'));

    // Act
    await user.type(dialog.getByRole('textbox', { name: 'Lifecycle hook name' }), 'drain it');
    await user.click(dialog.getByRole('button', { name: 'Create' }));
    expect(dialog.getByText(/^Use only the letters A-Z and a-z/)).toBeInTheDocument();
    await user.clear(dialog.getByRole('textbox', { name: 'Lifecycle hook name' }));
    await user.type(dialog.getByRole('textbox', { name: 'Lifecycle hook name' }), 'drain');
    await user.click(dialog.getByRole('button', { name: /^Lifecycle transition/ }));
    await user.click(await screen.findByRole('option', { name: 'Instance terminate' }));
    fireEvent.change(dialog.getByRole('spinbutton', { name: /Heartbeat timeout/ }), {
      target: { value: '29' },
    });
    await user.click(dialog.getByRole('button', { name: 'Create' }));
    expect(dialog.getByText('Enter a whole number from 30 to 7200.')).toBeInTheDocument();
    fireEvent.change(dialog.getByRole('spinbutton', { name: /Heartbeat timeout/ }), {
      target: { value: '60' },
    });
    await user.click(dialog.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Successfully created lifecycle hook drain.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', HOOKS_PATH)).toEqual([
      {
        name: 'drain',
        transition: 'autoscaling:EC2_INSTANCE_TERMINATING',
        heartbeatTimeout: 60,
        defaultResult: 'ABANDON',
      },
    ]);
  });

  it('should say that metadata cannot be removed instead of dropping the change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    await openTab(user);
    await user.click(await screen.findByRole('radio', { name: 'Select prepare' }));
    await chooseAction(user, HOOKS_MENU, 'Edit');
    const dialog = within(screen.getByRole('dialog'));

    // Act
    await user.clear(dialog.getByRole('textbox', { name: /Notification metadata/ }));
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(dialog.getByText(/Metadata can be changed but not removed/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', `${HOOKS_PATH}/prepare`)).toHaveLength(0);
  });

  it('should send only the changed settings of a hook', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    await openTab(user);
    await user.click(await screen.findByRole('radio', { name: 'Select prepare' }));
    await chooseAction(user, HOOKS_MENU, 'Edit');
    const dialog = within(screen.getByRole('dialog'));

    // Act
    fireEvent.change(dialog.getByRole('spinbutton', { name: /Heartbeat timeout/ }), {
      target: { value: '61' },
    });
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText('Successfully updated lifecycle hook prepare.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', `${HOOKS_PATH}/prepare`)).toEqual([
      { heartbeatTimeout: 61 },
    ]);
  });

  it('should delete a hook', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup();
    await openTab(user);
    await user.click(await screen.findByRole('radio', { name: 'Select prepare' }));
    await chooseAction(user, HOOKS_MENU, 'Delete');
    const dialog = within(screen.getByRole('dialog'));

    // Act
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Lifecycle hook prepare was deleted.')).toBeVisible();
  });
});

describe('warm pool', () => {
  it('should create a warm pool up to the size of the group', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    await openTab(user);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create warm pool' }));
    const dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('checkbox', { name: /Reuse on scale in/ }));
    await user.click(dialog.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText(`Successfully created the warm pool of ${GROUP_NAME}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', WARM_POOL_PATH)).toEqual([
      { minSize: 0, poolState: 'Stopped', reuseOnScaleIn: true },
    ]);
  });

  it('should send only the changed settings of a warm pool', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({ pool: warmPool({ maxPreparedCapacity: 3 }) });
    await openTab(user);
    await user.click(await screen.findByRole('button', { name: 'Edit warm pool' }));
    const dialog = within(screen.getByRole('dialog'));

    // Act
    await user.clear(dialog.getByRole('spinbutton', { name: /Maximum prepared capacity/ }));
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the warm pool of ${GROUP_NAME}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', WARM_POOL_PATH)).toEqual([
      { maxPreparedCapacity: null },
    ]);
  });

  it('should list the instances of the pool and delete it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({ pool: warmPool() });
    await openTab(user);
    expect(await screen.findByText('Warmed:Stopped')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete warm pool' }));
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Warm pool of ${GROUP_NAME} was deleted.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', WARM_POOL_PATH)).toHaveLength(1);
  });
});

describe('instance refresh', () => {
  const NUMBERED = {
    launchTemplate: { launchTemplateId: TEMPLATE_ID, launchTemplateName: 'web', version: '1' },
  };

  it('should start a refresh to another version with auto rollback', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({ overrides: NUMBERED });
    await openTab(user, 'Instance refresh');
    await user.click(await screen.findByRole('button', { name: 'Start instance refresh' }));
    const dialog = within(screen.getByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('checkbox', { name: /Update launch template/ }));
    await user.click(await dialog.findByRole('button', { name: /^Version/ }));
    await user.click(await screen.findByRole('option', { name: /^2/ }));
    await user.click(dialog.getByRole('checkbox', { name: /Enable auto rollback/ }));
    await user.click(dialog.getByRole('button', { name: 'Start instance refresh' }));

    // Assert
    expect(
      await screen.findByText(`Successfully started an instance refresh of ${GROUP_NAME}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', REFRESHES_PATH)).toEqual([
      {
        minHealthyPercentage: 90,
        maxHealthyPercentage: 100,
        skipMatching: false,
        autoRollback: true,
        launchTemplate: { launchTemplateId: TEMPLATE_ID, version: '2' },
      },
    ]);
  });

  it('should start from the instance maintenance policy of the group', async () => {
    // Arrange
    const user = userEvent.setup();
    const instanceMaintenancePolicy = { minHealthyPercentage: 100, maxHealthyPercentage: 150 };
    const fetchMock = mockGroup({ overrides: { instanceMaintenancePolicy } });
    await openTab(user, 'Instance refresh');
    await user.click(await screen.findByRole('button', { name: 'Start instance refresh' }));
    const dialog = within(screen.getByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Start instance refresh' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', REFRESHES_PATH)).toMatchObject([
        instanceMaintenancePolicy,
      ]),
    );
  });

  it('should offer auto rollback only to a group with a numbered version', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup();
    await openTab(user, 'Instance refresh');
    await user.click(await screen.findByRole('button', { name: 'Start instance refresh' }));
    const dialog = within(screen.getByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('checkbox', { name: /Update launch template/ }));

    // Assert
    expect(dialog.getByRole('checkbox', { name: /Enable auto rollback/ })).toBeDisabled();
  });

  it('should cancel the active refresh', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({
      refreshes: [instanceRefresh({ status: 'InProgress', percentageComplete: 50, endTime: null })],
    });
    await openTab(user, 'Instance refresh');
    expect(await screen.findByText('In progress')).toBeInTheDocument();

    // Act
    await chooseAction(user, 0, 'Cancel');

    // Assert
    expect(await screen.findByText(/The instance refresh is being cancelled/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${REFRESHES_PATH}/cancel`)).toHaveLength(1);
  });
});
