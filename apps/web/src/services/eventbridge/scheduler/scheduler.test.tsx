import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { ScheduleDetail } from './scheduler-types';

const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/scheduler';
const SCHEDULES = '/api/eventbridge/schedules';

const schedule: ScheduleDetail = {
  name: 'nightly',
  groupName: 'reports',
  arn: 'arn:aws:scheduler:us-east-1:000000000000:schedule/reports/nightly',
  state: 'ENABLED',
  targetArn: QUEUE_ARN,
  targetKind: 'sqs',
  createdAt: '2026-12-01T08:00:00.000Z',
  modifiedAt: '2026-12-01T08:00:00.000Z',
  description: 'Nightly report',
  scheduleExpression: 'cron(0 2 * * ? *)',
  timeZone: 'Europe/Athens',
  startAt: '2026-12-01T22:00:00.000Z',
  endAt: null,
  flexibleWindowMinutes: 15,
  actionAfterCompletion: 'NONE',
  kmsKeyArn: null,
  target: {
    arn: QUEUE_ARN,
    kind: 'sqs',
    roleArn: ROLE_ARN,
    input: 'run',
    sqsMessageGroupId: null,
    kinesisPartitionKey: null,
    event: null,
    ecsTask: null,
    maximumRetryAttempts: 3,
    maximumEventAgeInSeconds: 5400,
    deadLetterQueueArn: null,
  },
};

const group = {
  name: 'reports',
  arn: 'arn:aws:scheduler:us-east-1:000000000000:schedule-group/reports',
  state: 'ACTIVE',
  isDefault: false,
  createdAt: null,
  modifiedAt: null,
};

const routes = {
  [SCHEDULES]: { body: { schedules: [schedule] } },
  '/api/eventbridge/schedule-groups': {
    body: { scheduleGroups: [{ ...group, name: 'default', isDefault: true, arn: 'a' }, group] },
  },
  '/api/sqs/queues': { body: { queues: [{ name: 'orders', arn: QUEUE_ARN }] } },
  '/api/eventbridge/service-roles': {
    body: {
      roles: [
        {
          name: 'scheduler',
          arn: ROLE_ARN,
          servicePrincipals: ['scheduler.amazonaws.com'],
          createdAt: null,
        },
      ],
    },
  },
  [`${SCHEDULES}/reports/nightly`]: { body: { schedule } },
};

async function chooseOption(user: ReturnType<typeof userEvent.setup>, field: RegExp, name: RegExp) {
  await user.click(screen.getByRole('button', { name: field }));
  await user.click(await screen.findByRole('option', { name }));
}

describe('Schedules list', () => {
  it('should show the schedules of every group and disable the selected one', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...routes,
      [`POST ${SCHEDULES}/reports/nightly/disable`]: { status: 204 },
    });
    const user = userEvent.setup();
    renderApp('/eventbridge/schedules');

    // Act
    const row = await screen.findByRole('row', { name: /nightly/ });
    expect(within(row).getByText('SQS queue: orders')).toBeInTheDocument();
    await user.click(within(row).getByRole('radio'));
    await user.click(screen.getByRole('button', { name: 'Disable' }));

    // Assert
    expect(await screen.findByText('Schedule nightly was disabled.')).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'POST', `${SCHEDULES}/reports/nightly/disable`),
    ).toHaveLength(1);
  });
});

describe('Create schedule', () => {
  it('should create a role for the target, then the schedule with it', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...routes,
      'POST /api/eventbridge/service-roles': { status: 201, body: { role: { arn: ROLE_ARN } } },
      [`POST ${SCHEDULES}`]: { status: 201, body: { arn: schedule.arn } },
    });
    const user = userEvent.setup();
    renderApp('/eventbridge/schedules/create?group=reports');

    // Act
    await user.type(await screen.findByLabelText('Schedule name'), 'nightly');
    await user.click(screen.getByRole('radio', { name: /Rate-based schedule/ }));
    await chooseOption(user, /^Flexible time window/, /^Off$/);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await chooseOption(user, /^Target API/, /SQS queue/);
    fireEvent.change(screen.getByRole('combobox', { name: /SQS queue/ }), {
      target: { value: QUEUE_ARN },
    });
    await user.type(screen.getByRole('textbox', { name: /^Message body/ }), 'run');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'Permissions' });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Create schedule' }));

    // Assert
    expect(
      await screen.findByText('Schedule nightly was created successfully.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', '/api/eventbridge/service-roles')).toEqual([
      {
        roleName: expect.stringMatching(/^Amazon_EventBridge_Scheduler_/) as string,
        service: 'scheduler',
        targetArns: [QUEUE_ARN],
        taskDefinitionArns: [],
        kmsKeyArns: [],
      },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', SCHEDULES)).toEqual([
      {
        name: 'nightly',
        groupName: 'reports',
        scheduleExpression: 'rate(5 minutes)',
        timeZone: expect.any(String) as string,
        flexibleWindowMinutes: null,
        state: 'ENABLED',
        actionAfterCompletion: 'NONE',
        target: {
          arn: QUEUE_ARN,
          input: 'run',
          roleArn: ROLE_ARN,
          maximumRetryAttempts: 185,
          maximumEventAgeInSeconds: 86400,
        },
      },
    ]);
  });

  it('should stay on the first step until its fields are complete', async () => {
    mockApi(routes);
    const user = userEvent.setup();
    renderApp('/eventbridge/schedules/create');

    await user.click(await screen.findByRole('button', { name: 'Next' }));

    expect(await screen.findByText(/Enter a schedule name/)).toBeInTheDocument();
    expect(screen.getByText('Choose a flexible time window, or Off.')).toBeInTheDocument();
  });
});

describe('Edit schedule', () => {
  it('should send back every setting it was opened with', async () => {
    // Arrange
    const path = `${SCHEDULES}/reports/nightly`;
    const fetchMock = mockApi({ ...routes, [`PUT ${path}`]: { body: { arn: schedule.arn } } });
    const user = userEvent.setup();
    renderApp('/eventbridge/schedules/reports/nightly/edit');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Save schedule' }));

    // Assert
    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', path)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'PUT', path)[0]).toEqual({
      description: 'Nightly report',
      scheduleExpression: 'cron(0 2 * * ? *)',
      timeZone: 'Europe/Athens',
      startAt: '2026-12-01T22:00:00.000Z',
      flexibleWindowMinutes: 15,
      state: 'ENABLED',
      actionAfterCompletion: 'NONE',
      target: {
        arn: QUEUE_ARN,
        input: 'run',
        roleArn: ROLE_ARN,
        maximumRetryAttempts: 3,
        maximumEventAgeInSeconds: 5400,
      },
    });
  });
});

describe('Schedule details', () => {
  it('should show the target and the retry policy in their tabs', async () => {
    mockApi(routes);
    const user = userEvent.setup();
    renderApp('/eventbridge/schedules/reports/nightly');

    await user.click(await screen.findByRole('tab', { name: 'Target' }));
    expect(screen.getByRole('link', { name: 'orders' })).toHaveAttribute(
      'href',
      '/sqs/queues/orders',
    );
    await user.click(screen.getByRole('tab', { name: 'Retry policy' }));
    expect(screen.getByText('1 hour 30 minutes')).toBeInTheDocument();
  });
});

describe('Schedule groups', () => {
  it('should not let the default group be deleted', async () => {
    mockApi(routes);
    const user = userEvent.setup();
    renderApp('/eventbridge/schedule-groups');

    const row = await screen.findByRole('row', { name: /default/ });
    await user.click(within(row).getByRole('radio'));

    expect(screen.getByRole('button', { name: 'Delete' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('should create a group with its tags', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...routes,
      'POST /api/eventbridge/schedule-groups': { status: 201, body: { arn: group.arn } },
      '/api/eventbridge/schedule-groups/reports': {
        body: { scheduleGroup: { ...group, tags: {} } },
      },
      [`${SCHEDULES}?group=reports`]: { body: { schedules: [] } },
    });
    const user = userEvent.setup();
    renderApp('/eventbridge/schedule-groups/create');

    // Act
    await user.type(await screen.findByLabelText('Schedule group name'), 'reports');
    await user.click(screen.getByRole('button', { name: 'Create schedule group' }));

    // Assert
    expect(
      await screen.findByText('Schedule group reports was created successfully.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', '/api/eventbridge/schedule-groups')).toEqual([
      { name: 'reports', tags: {} },
    ]);
  });
});
