import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  clusterApiUrl,
  clusterDetail,
  DEFAULT_SECURITY_GROUP_ID,
  SUBNET_IDS,
  VPC_ID,
  workloadPickerRoutes,
} from '../clusters/clusters-test-data';
import { ecsPaths } from '../ecs-paths';
import type { ScheduledTask } from './scheduled-tasks-types';

type Routes = Parameters<typeof mockApi>[0];
type User = ReturnType<typeof userEvent.setup>;

const CLUSTER = 'dev';
const LIST_API_PATH = clusterApiUrl(CLUSTER, '/scheduled-tasks');
const NIGHTLY_API_PATH = `${LIST_API_PATH}/nightly`;
const RULE_API_PATH = '/api/eventbridge/buses/default/rules/nightly';
const TAB_PATH = ecsPaths.cluster(CLUSTER, 'scheduled-tasks');
const EVENTS_ROLE_ARN = 'arn:aws:iam::000000000000:role/ecsEventsRole';
const REPORTS_ROLE_ARN = 'arn:aws:iam::000000000000:role/reports';
const NETWORK = {
  subnets: SUBNET_IDS,
  securityGroups: [DEFAULT_SECURITY_GROUP_ID],
  assignPublicIp: true,
};

function scheduledTask(overrides: Partial<ScheduledTask> = {}): ScheduledTask {
  return {
    ruleName: 'nightly',
    ruleArn: 'arn:aws:events:us-east-1:000000000000:rule/nightly',
    description: 'Reports',
    state: 'ENABLED',
    scheduleExpression: 'cron(0 2 * * ? *)',
    taskDefinition: 'web:2',
    taskCount: 2,
    launchType: 'FARGATE',
    network: NETWORK,
    roleArn: EVENTS_ROLE_ARN,
    containerOverrides: [],
    otherTargetCount: 0,
    ...overrides,
  };
}

function routes(scheduledTasks: ScheduledTask[], extra: Routes = {}): Routes {
  const pickers = workloadPickerRoutes();
  return {
    ...pickers,
    '/api/ec2/network/subnets': pickers[`/api/ec2/network/subnets?vpcId=${VPC_ID}`] ?? {},
    '/api/ec2/network/security-groups': { body: { securityGroups: [] } },
    '/api/eventbridge/service-roles': {
      body: {
        roles: [
          { name: 'reports', arn: REPORTS_ROLE_ARN, servicePrincipals: ['events.amazonaws.com'] },
          { name: 'other', arn: 'arn:other', servicePrincipals: ['ec2.amazonaws.com'] },
        ],
      },
    },
    [clusterApiUrl(CLUSTER)]: { body: { cluster: clusterDetail(CLUSTER) } },
    [LIST_API_PATH]: { body: { scheduledTasks } },
    ...extra,
  };
}

async function waitForNetworking(): Promise<void> {
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /^VPC/ })).toHaveTextContent(VPC_ID),
  );
  for (const subnetId of SUBNET_IDS) {
    expect(await screen.findByText(subnetId)).toBeInTheDocument();
  }
}

async function selectRow(user: User): Promise<void> {
  await user.click(await screen.findByRole('radio', { name: /nightly/ }));
}

describe('ScheduledTasksTab', () => {
  it('should list the schedules with their rule, state and task definition', async () => {
    // Arrange
    mockApi(routes([scheduledTask()]));

    // Act
    renderApp(TAB_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: 'nightly' })).toHaveAttribute(
      'href',
      '/eventbridge/rules/default/nightly',
    );
    const row = screen.getByRole('row', { name: /nightly/ });
    expect(within(row).getByText('Enabled')).toBeInTheDocument();
    expect(within(row).getByText('cron(0 2 * * ? *)')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'web:2' })).toHaveAttribute(
      'href',
      '/ecs/task-definitions/web/2',
    );
  });

  it('should say that a schedule without a revision follows the latest one', async () => {
    // Arrange
    mockApi(routes([scheduledTask({ taskDefinition: 'web' })]));

    // Act
    renderApp(TAB_PATH);

    // Assert
    const row = await screen.findByRole('row', { name: /nightly/ });
    expect(within(row).getByRole('link', { name: 'web (always the latest)' })).toHaveAttribute(
      'href',
      '/ecs/task-definitions/web',
    );
  });

  it('should turn the selected schedule off', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      routes([scheduledTask()], { [`POST ${RULE_API_PATH}/disable`]: { status: 204 } }),
    );
    renderApp(TAB_PATH);
    await selectRow(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Disable' }));

    // Assert
    expect(await screen.findByText('Scheduled task nightly was disabled.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${RULE_API_PATH}/disable`)).toHaveLength(1);
  });

  it('should name the other targets that are lost before deleting the rule', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi(
      routes([], {
        [LIST_API_PATH]: () => ({
          body: { scheduledTasks: isDeleted ? [] : [scheduledTask({ otherTargetCount: 2 })] },
        }),
        [`DELETE ${RULE_API_PATH}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      }),
    );
    renderApp(TAB_PATH);
    await selectRow(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Its 2 other targets go too\./)).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Scheduled task nightly was deleted.')).toBeInTheDocument();
    expect(await screen.findByText('No scheduled tasks')).toBeInTheDocument();
  });
});

describe('CreateScheduledTaskPage', () => {
  const createPath = `${ecsPaths.createScheduledTask(CLUSTER)}?taskDefinition=web:2`;

  it('should create a rule that runs the task every five minutes by default', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      routes([scheduledTask()], {
        [`POST ${LIST_API_PATH}`]: { status: 201, body: { scheduledTask: scheduledTask() } },
      }),
    );
    renderApp(createPath);
    await waitForNetworking();

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Scheduled rule name' }), 'nightly');
    await user.click(screen.getByRole('button', { name: 'Create scheduled task' }));

    // Assert
    expect(await screen.findByText('Scheduled task nightly was created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_API_PATH)).toEqual([
      {
        ruleName: 'nightly',
        scheduleExpression: 'rate(5 minutes)',
        taskDefinition: 'web:2',
        taskCount: 1,
        network: NETWORK,
        containerOverrides: [],
      },
    ]);
    expect(await screen.findByRole('tab', { name: 'Scheduled tasks' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('should let the schedule follow the latest revision', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      routes([scheduledTask()], {
        [`POST ${LIST_API_PATH}`]: { status: 201, body: { scheduledTask: scheduledTask() } },
      }),
    );
    renderApp(createPath);
    await waitForNetworking();

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Scheduled rule name' }), 'nightly');
    await user.click(screen.getByRole('button', { name: /^Task definition revision/ }));
    await user.click(await screen.findByRole('option', { name: /Always the latest/ }));
    await user.click(screen.getByRole('button', { name: 'Create scheduled task' }));

    // Assert
    expect(await screen.findByText('Scheduled task nightly was created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_API_PATH)).toMatchObject([
      { taskDefinition: 'web', network: NETWORK },
    ]);
  });

  it('should explain what is missing and send nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes([]));
    renderApp(ecsPaths.createScheduledTask(CLUSTER));
    await waitForNetworking();

    // Act
    const taskCount = screen.getByRole('spinbutton', { name: 'Number of tasks' });
    await user.clear(taskCount);
    await user.type(taskCount, '11');
    await user.click(screen.getByRole('radio', { name: /Cron expression/ }));
    await user.clear(screen.getByRole('textbox', { name: /Hours$/ }));
    await user.click(screen.getByRole('button', { name: 'Create scheduled task' }));

    // Assert
    expect(screen.getByText('Enter a rule name.')).toBeInTheDocument();
    expect(screen.getByText('Enter a value for every field.')).toBeInTheDocument();
    expect(screen.getByText('Choose a task definition family and revision.')).toBeInTheDocument();
    expect(screen.getByText('Enter a number from 1 to 10.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_API_PATH)).toHaveLength(0);
  });

  it('should show a taken name on its field until the name changes', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      routes([], {
        [`POST ${LIST_API_PATH}`]: {
          status: 409,
          body: errorBody('ResourceAlreadyExistsException', 'Rule nightly already exists.'),
        },
      }),
    );
    renderApp(createPath);
    await waitForNetworking();
    const nameField = screen.getByRole('textbox', { name: 'Scheduled rule name' });
    await user.type(nameField, 'nightly');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create scheduled task' }));

    // Assert
    const message = 'A rule named nightly already exists on the default event bus.';
    expect(await screen.findByText(message)).toBeInTheDocument();
    await waitFor(() => expect(nameField).toHaveFocus());
    await user.type(nameField, '-2');
    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });

  it('should show the not found state when the cluster does not exist', async () => {
    mockApi({
      [clusterApiUrl(CLUSTER)]: {
        status: 404,
        body: errorBody('ClusterNotFoundException', 'The cluster dev does not exist.'),
      },
    });

    renderApp(createPath);

    expect(await screen.findByText('Cluster not found')).toBeInTheDocument();
  });
});

describe('EditScheduledTaskPage', () => {
  const editPath = ecsPaths.editScheduledTask(CLUSTER, 'nightly');

  it('should start from the saved schedule and keep a command that holds a comma', async () => {
    // Arrange
    const user = userEvent.setup();
    const saved = scheduledTask({
      roleArn: REPORTS_ROLE_ARN,
      otherTargetCount: 1,
      containerOverrides: [{ name: 'web', command: ['sh', '-c', 'echo a,b'] }],
    });
    const fetchMock = mockApi(
      routes([saved], {
        [NIGHTLY_API_PATH]: { body: { scheduledTask: saved } },
        [`PUT ${NIGHTLY_API_PATH}`]: { body: { scheduledTask: saved } },
      }),
    );
    renderApp(editPath);
    await waitForNetworking();
    expect(screen.getByText(/This rule has other targets too\./)).toBeInTheDocument();

    // Act
    const hours = screen.getByRole('textbox', { name: /Hours$/ });
    await user.clear(hours);
    await user.type(hours, '3');
    await user.clear(screen.getByRole('textbox', { name: 'Scheduled rule description' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Scheduled task nightly was updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', NIGHTLY_API_PATH)).toEqual([
      {
        scheduleExpression: 'cron(0 3 * * ? *)',
        taskDefinition: 'web:2',
        taskCount: 2,
        network: NETWORK,
        containerOverrides: [{ name: 'web', command: ['sh', '-c', 'echo a,b'] }],
        roleArn: REPORTS_ROLE_ARN,
      },
    ]);
  });

  it('should keep a task definition without a revision that was not touched', async () => {
    // Arrange
    const user = userEvent.setup();
    const saved = scheduledTask({
      taskDefinition: 'web',
      containerOverrides: [{ name: 'web', command: ['run'] }],
    });
    const fetchMock = mockApi(
      routes([saved], {
        [NIGHTLY_API_PATH]: { body: { scheduledTask: saved } },
        [`PUT ${NIGHTLY_API_PATH}`]: { body: { scheduledTask: saved } },
      }),
    );
    renderApp(editPath);
    await waitForNetworking();

    // Act
    expect(screen.getByRole('button', { name: /^Task definition revision/ })).toHaveTextContent(
      'Always the latest',
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Scheduled task nightly was updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', NIGHTLY_API_PATH)).toMatchObject([
      { taskDefinition: 'web', containerOverrides: [{ name: 'web', command: ['run'] }] },
    ]);
  });

  it('should show the not found state when the cluster has no such schedule', async () => {
    mockApi(
      routes([], {
        [NIGHTLY_API_PATH]: {
          status: 404,
          body: errorBody('ScheduledTaskNotFoundException', 'No scheduled task nightly.'),
        },
      }),
    );

    renderApp(editPath);

    expect(await screen.findByText('Scheduled task not found')).toBeInTheDocument();
  });
});
