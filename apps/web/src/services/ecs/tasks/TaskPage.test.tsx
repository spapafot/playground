import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { clusterApiUrl, taskDetail } from '../clusters/clusters-test-data';
import type { TaskDetail } from '../clusters/clusters-types';
import { ecsPaths } from '../ecs-paths';

const CLUSTER = 'dev';
const TASK_ID = '0a1b2c3d4e5f60718293a4b5c6d7e8f9';
const TASK_API_PATH = clusterApiUrl(CLUSTER, `/tasks/${TASK_ID}`);
const STOP_API_PATH = clusterApiUrl(CLUSTER, '/tasks/stop');

function taskRoutes(
  task: TaskDetail = taskDetail(CLUSTER, TASK_ID),
  extra: Parameters<typeof mockApi>[0] = {},
): Parameters<typeof mockApi>[0] {
  return { [TASK_API_PATH]: { body: { task } }, ...extra };
}

function stoppedTask(): TaskDetail {
  const task = taskDetail(CLUSTER, TASK_ID);
  return {
    ...task,
    lastStatus: 'STOPPED',
    desiredStatus: 'STOPPED',
    stoppedAt: '2026-11-20T09:20:00.000Z',
    stopCode: 'UserInitiated',
    stoppedReason: 'Stopped from the console',
    containers: task.containers.map((container) => ({
      ...container,
      lastStatus: 'STOPPED',
      exitCode: 143,
    })),
  };
}

describe('TaskPage', () => {
  it('should show the task overview, its configuration and its containers', async () => {
    // Arrange
    mockApi(taskRoutes());

    // Act
    renderApp(ecsPaths.task(CLUSTER, TASK_ID));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: TASK_ID })).toBeVisible();
    expect(await screen.findByText('Task overview')).toBeInTheDocument();
    expect(screen.getByText('Linux/X86_64')).toBeInTheDocument();
    expect(screen.getByText('.25 vCPU | .5 GB')).toBeInTheDocument();
    expect(screen.getByText('1.4.0')).toBeInTheDocument();
    expect(screen.getByText('family:web')).toBeInTheDocument();
    expect(screen.getByText('us-east-1a')).toBeInTheDocument();
    expect(screen.getByText('172.31.0.10')).toBeInTheDocument();
    expect(screen.getByText('eni-0abc1234')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'web:2' })).toHaveAttribute(
      'href',
      ecsPaths.revision('web', 2),
    );
    expect(screen.queryByText('Stopped reason')).toBeNull();
    const containers = screen.getByRole('table', { name: /Containers/ });
    const row = within(containers).getAllByRole('row')[1];
    expect(row).toHaveTextContent('public.ecr.aws/docker/library/nginx:latest');
    expect(row).toHaveTextContent('Yes');
    expect(screen.getByRole('button', { name: 'Stop' })).toBeEnabled();
  });

  it('should show why a stopped task stopped and disable Stop', async () => {
    // Arrange
    mockApi(taskRoutes(stoppedTask()));

    // Act
    renderApp(ecsPaths.task(CLUSTER, TASK_ID));

    // Assert
    expect(await screen.findByText('Stopped from the console')).toBeInTheDocument();
    expect(screen.getByText('Stopped at')).toBeInTheDocument();
    const containers = screen.getByRole('table', { name: /Containers/ });
    expect(within(containers).getAllByRole('row')[1]).toHaveTextContent('143');
    expect(screen.getByRole('button', { name: 'Stop' })).toBeDisabled();
  });

  it('should stop the task after confirming', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      taskRoutes(undefined, {
        [`POST ${STOP_API_PATH}`]: { body: { stoppedTaskIds: [TASK_ID], failures: [] } },
      }),
    );
    renderApp(ecsPaths.task(CLUSTER, TASK_ID));
    await user.click(await screen.findByRole('button', { name: 'Stop' }));
    const dialog = screen.getByRole('dialog', { name: 'Stop task' });
    expect(within(dialog).getByRole('list', { name: 'Tasks to stop' })).toHaveTextContent(TASK_ID);

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Stop' }));

    // Assert
    expect(await screen.findByText('Stopped 1 task.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', STOP_API_PATH)).toEqual([{ taskIds: [TASK_ID] }]);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Stop task' })).toBeNull());
  });

  it('should show a failure of the stop in an error flash', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      taskRoutes(undefined, {
        [`POST ${STOP_API_PATH}`]: {
          body: {
            stoppedTaskIds: [],
            failures: [{ taskId: TASK_ID, message: 'The referenced task was not found.' }],
          },
        },
      }),
    );
    renderApp(ecsPaths.task(CLUSTER, TASK_ID));
    await user.click(await screen.findByRole('button', { name: 'Stop' }));
    const dialog = screen.getByRole('dialog', { name: 'Stop task' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Stop' }));

    // Assert
    expect(await screen.findByText(`Failed to stop task ${TASK_ID}`)).toBeInTheDocument();
    expect(screen.getByText('The referenced task was not found.')).toBeInTheDocument();
  });

  it('should show why the stop was refused in the dialog and keep the task', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'Cluster not found.';
    mockApi(
      taskRoutes(undefined, {
        [`POST ${STOP_API_PATH}`]: {
          status: 400,
          body: errorBody('ClusterNotFoundException', message),
        },
      }),
    );
    renderApp(ecsPaths.task(CLUSTER, TASK_ID));
    await user.click(await screen.findByRole('button', { name: 'Stop' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Stop task' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Stop' }));

    // Assert
    await expectErrorInDialog('Stop task', { header: 'Failed to stop tasks', message });
    expect(dialog.getByRole('list', { name: 'Tasks to stop' })).toHaveTextContent(TASK_ID);
  });

  it('should keep the aws: tags out of Manage tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const task = taskDetail(CLUSTER, TASK_ID, {
      tags: { 'aws:ecs:serviceName': 'web-svc', team: 'web' },
    });
    const fetchMock = mockApi(taskRoutes(task, { [`PUT ${TASK_API_PATH}/tags`]: { status: 204 } }));
    renderApp(`${ecsPaths.task(CLUSTER, TASK_ID)}?tab=tags`);
    expect(await screen.findByText('aws:ecs:serviceName')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Manage tags' }));
    const dialog = screen.getByRole('dialog', { name: 'Manage tags' });
    expect(within(dialog).getAllByPlaceholderText('Enter key')).toHaveLength(1);

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(`Tags of ${TASK_ID} have been updated.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${TASK_API_PATH}/tags`)).toEqual([
      { tags: { team: 'web' } },
    ]);
  });

  it('should disable Manage tags on a stopped task', async () => {
    // Arrange
    mockApi(taskRoutes(stoppedTask()));

    // Act
    renderApp(`${ecsPaths.task(CLUSTER, TASK_ID)}?tab=tags`);

    // Assert
    expect(await screen.findByRole('button', { name: 'Manage tags' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should say when the task does not exist', async () => {
    // Arrange
    mockApi({
      [TASK_API_PATH]: { status: 404, body: errorBody('NOT_FOUND', 'Task not found.') },
    });

    // Act
    renderApp(ecsPaths.task(CLUSTER, TASK_ID));

    // Assert
    expect(await screen.findByText('Task not found')).toBeInTheDocument();
    expect(
      screen.getByText(
        `The task ${TASK_ID} does not exist in the cluster ${CLUSTER}. Stopped tasks are kept for a short time only.`,
        { exact: false },
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View tasks' })).toHaveAttribute(
      'href',
      ecsPaths.cluster(CLUSTER, 'tasks'),
    );
  });
});
