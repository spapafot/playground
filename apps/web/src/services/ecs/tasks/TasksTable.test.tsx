import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { clusterApiUrl, clusterDetail, taskSummary } from '../clusters/clusters-test-data';
import { ecsPaths } from '../ecs-paths';

type User = ReturnType<typeof userEvent.setup>;

const CLUSTER = 'dev';
const STOP_API_PATH = clusterApiUrl(CLUSTER, '/tasks/stop');
const RUNNING_TASKS_API_PATH = clusterApiUrl(CLUSTER, '/tasks?desiredStatus=RUNNING');
const STOPPED_TASKS_API_PATH = clusterApiUrl(CLUSTER, '/tasks?desiredStatus=STOPPED');
const RUNNING_TASKS = ['task-1', 'task-2', 'task-3'].map((taskId) => taskSummary(CLUSTER, taskId));

function tasksTabRoutes(extra: Parameters<typeof mockApi>[0] = {}): Parameters<typeof mockApi>[0] {
  return {
    [clusterApiUrl(CLUSTER)]: { body: { cluster: clusterDetail(CLUSTER) } },
    [clusterApiUrl(CLUSTER, '/services')]: { body: { services: [] } },
    [RUNNING_TASKS_API_PATH]: { body: { tasks: RUNNING_TASKS } },
    [`POST ${STOP_API_PATH}`]: ({ body }) => ({
      body: { stoppedTaskIds: (body as { taskIds: string[] }).taskIds, failures: [] },
    }),
    ...extra,
  };
}

async function chooseStopAction(user: User, action: string): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: 'Stop' }));
  await user.click(screen.getByRole('menuitem', { name: action }));
  return screen.getByRole('dialog', { name: 'Stop task' });
}

describe('TasksTable', () => {
  it('should stop the selected tasks', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(tasksTabRoutes());
    renderApp(ecsPaths.cluster(CLUSTER, 'tasks'));
    await user.click(await screen.findByRole('checkbox', { name: 'Select task-1' }));
    await user.click(screen.getByRole('checkbox', { name: 'Select task-3' }));
    const dialog = await chooseStopAction(user, 'Stop selected');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Stop' }));

    // Assert
    expect(await screen.findByText('Stopped 2 tasks.')).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'POST', STOP_API_PATH) as { taskIds: string[] }[];
    expect([...(body?.taskIds ?? [])].sort()).toEqual(['task-1', 'task-3']);
  });

  it('should stop every running task with Stop all', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(tasksTabRoutes());
    renderApp(ecsPaths.cluster(CLUSTER, 'tasks'));
    await screen.findByRole('link', { name: 'task-1' });
    const dialog = await chooseStopAction(user, 'Stop all');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Stop' }));

    // Assert
    expect(await screen.findByText('Stopped 3 tasks.')).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'POST', STOP_API_PATH) as { taskIds: string[] }[];
    expect([...(body?.taskIds ?? [])].sort()).toEqual(['task-1', 'task-2', 'task-3']);
  });

  it('should keep Stop selected disabled until a task is selected', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(tasksTabRoutes());
    renderApp(ecsPaths.cluster(CLUSTER, 'tasks'));
    await screen.findByRole('link', { name: 'task-1' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Stop' }));

    // Assert
    expect(screen.getByRole('menuitem', { name: 'Stop selected' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should list the stopped tasks when the desired status filter is Stopped', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      tasksTabRoutes({
        [STOPPED_TASKS_API_PATH]: {
          body: {
            tasks: [
              taskSummary(CLUSTER, 'task-old', { lastStatus: 'STOPPED', desiredStatus: 'STOPPED' }),
            ],
          },
        },
      }),
    );
    renderApp(ecsPaths.cluster(CLUSTER, 'tasks'));
    await screen.findByRole('link', { name: 'task-1' });

    // Act
    await user.click(screen.getByRole('button', { name: /^Filter desired status/ }));
    await user.click(within(screen.getByRole('listbox')).getByText('Stopped'));

    // Assert
    expect(await screen.findByRole('link', { name: 'task-old' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'task-1' })).toBeNull();
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'GET', STOPPED_TASKS_API_PATH)).toHaveLength(1),
    );
  });

  it('should open Run task from the table', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(tasksTabRoutes());
    renderApp(ecsPaths.cluster(CLUSTER, 'tasks'));
    await screen.findByRole('link', { name: 'task-1' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Run new task' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Run task' })).toBeVisible();
  });
});
