import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { doubleClickNext } from '../../../test/double-click';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { ScheduleDetail } from './scheduler-types';

const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders';
const STREAM_ARN = 'arn:aws:kinesis:us-east-1:000000000000:stream/orders';
const FIREHOSE_ARN = 'arn:aws:firehose:us-east-1:000000000000:deliverystream/audit';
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

  async function fillScheduleWizard(user: ReturnType<typeof userEvent.setup>) {
    await user.type(await screen.findByLabelText('Schedule name'), 'nightly');
    await user.click(screen.getByRole('radio', { name: /Rate-based schedule/ }));
    await chooseOption(user, /^Flexible time window/, /^Off$/);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await chooseOption(user, /^Target API/, /SQS queue/);
    fireEvent.change(screen.getByRole('combobox', { name: /SQS queue/ }), {
      target: { value: QUEUE_ARN },
    });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    const roleName = await screen.findByRole('textbox', { name: 'Service role name' });
    await user.clear(roleName);
    await user.type(roleName, 'nightly-role');
    await user.click(screen.getByRole('button', { name: 'Next' }));
  }

  it('should create nothing for a double click on "Next" before the review', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...routes,
      'POST /api/eventbridge/service-roles': { status: 201, body: { role: { arn: ROLE_ARN } } },
      [`POST ${SCHEDULES}`]: { status: 201, body: { arn: schedule.arn } },
    });
    const user = userEvent.setup();
    renderApp('/eventbridge/schedules/create?group=reports');
    await fillScheduleWizard(user);
    await user.click(await screen.findByRole('button', { name: 'Previous' }));

    // Act
    await doubleClickNext('Create schedule');

    // Assert
    expect(await screen.findByRole('button', { name: 'Create schedule' })).toBeEnabled();
    expect(getRequestBodies(fetchMock, 'POST', '/api/eventbridge/service-roles')).toEqual([]);
    expect(getRequestBodies(fetchMock, 'POST', SCHEDULES)).toEqual([]);
  });

  it('should delete the new role when the create fails, and make it again on the next try', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...routes,
      'POST /api/eventbridge/service-roles': { status: 201, body: { role: { arn: ROLE_ARN } } },
      'DELETE /api/eventbridge/service-roles/nightly-role': { status: 204 },
      [`POST ${SCHEDULES}`]: {
        status: 400,
        body: errorBody('ValidationException', 'Invalid Schedule Expression'),
      },
    });
    const user = userEvent.setup();
    renderApp('/eventbridge/schedules/create?group=reports');
    await fillScheduleWizard(user);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create schedule' }));
    await screen.findByText('Invalid Schedule Expression');
    await user.click(screen.getByRole('button', { name: 'Create schedule' }));
    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', SCHEDULES)).toHaveLength(2));

    // Assert
    expect(getRequestBodies(fetchMock, 'POST', '/api/eventbridge/service-roles')).toHaveLength(2);
    await waitFor(() =>
      expect(
        getRequestBodies(fetchMock, 'DELETE', '/api/eventbridge/service-roles/nightly-role'),
      ).toHaveLength(2),
    );
  });

  it('should not leave the settings with encryption customized but no key', async () => {
    // Arrange
    mockApi({ ...routes, '/api/kms/keys': { body: { keys: [] } } });
    const user = userEvent.setup();
    renderApp('/eventbridge/schedules/create?group=reports');
    await user.type(await screen.findByLabelText('Schedule name'), 'nightly');
    await user.click(screen.getByRole('radio', { name: /Rate-based schedule/ }));
    await chooseOption(user, /^Flexible time window/, /^Off$/);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await chooseOption(user, /^Target API/, /SQS queue/);
    fireEvent.change(screen.getByRole('combobox', { name: /SQS queue/ }), {
      target: { value: QUEUE_ARN },
    });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(
      await screen.findByRole('checkbox', { name: /Customize encryption settings/ }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(
      await screen.findByText('Choose a key, or clear "Customize encryption settings (advanced)".'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create schedule' })).not.toBeInTheDocument();
  });

  it('should put a taken name on the Name field', async () => {
    // Arrange
    mockApi({
      ...routes,
      'POST /api/eventbridge/service-roles': { status: 201, body: { role: { arn: ROLE_ARN } } },
      'DELETE /api/eventbridge/service-roles/nightly-role': { status: 204 },
      [`POST ${SCHEDULES}`]: {
        status: 409,
        body: errorBody('ConflictException', 'Schedule nightly already exists.'),
      },
    });
    const user = userEvent.setup();
    renderApp('/eventbridge/schedules/create?group=reports');
    await fillScheduleWizard(user);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create schedule' }));

    // Assert
    const nameField = await screen.findByLabelText('Schedule name');
    expect(nameField).toHaveAccessibleDescription(/Schedule nightly already exists\./);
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
  const path = `${SCHEDULES}/reports/nightly`;
  const openedWith = {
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
  };

  async function goToReview(user: ReturnType<typeof userEvent.setup>): Promise<void> {
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
  }

  it('should save nothing when nothing was changed', async () => {
    // Arrange
    const fetchMock = mockApi({ ...routes, [`PUT ${path}`]: { body: { arn: schedule.arn } } });
    const user = userEvent.setup();
    renderApp('/eventbridge/schedules/reports/nightly/edit');

    // Act
    await goToReview(user);
    await user.click(await screen.findByRole('button', { name: 'Save schedule' }));

    // Assert
    expect(await screen.findByRole('tab', { name: 'Target' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([]);
  });

  it('should send the edited settings with the ones it was opened with', async () => {
    // Arrange
    const fetchMock = mockApi({ ...routes, [`PUT ${path}`]: { body: { arn: schedule.arn } } });
    const user = userEvent.setup();
    renderApp('/eventbridge/schedules/reports/nightly/edit');
    const description = await screen.findByLabelText(/^Description/);

    // Act
    await user.clear(description);
    await user.type(description, 'Weekly');
    await goToReview(user);
    await user.click(await screen.findByRole('button', { name: 'Save schedule' }));

    // Assert
    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', path)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'PUT', path)[0]).toEqual({
      ...openedWith,
      description: 'Weekly',
      loaded: openedWith,
    });
  });
});

describe('Edit schedule after a change elsewhere', () => {
  const path = `${SCHEDULES}/reports/nightly`;

  function mockChange(changes: Partial<ScheduleDetail>) {
    const after = { ...schedule, description: 'Elsewhere', ...changes };
    return mockApi({
      ...routes,
      ...changedElsewhere({
        read: path,
        save: `PUT ${path}`,
        before: { schedule },
        after: { schedule: after },
        saved: { status: 200, body: { arn: schedule.arn } },
      }),
    });
  }

  it('should save the target as the form shows it and name the stored settings', async () => {
    // Arrange
    const user = userEvent.setup();
    const elsewhere = { ...schedule.target, input: 'elsewhere', maximumRetryAttempts: 9 };
    const fetchMock = mockChange({ target: elsewhere });
    renderApp('/eventbridge/schedules/reports/nightly/edit');
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    fireEvent.change(screen.getByRole('textbox', { name: /^Message/ }), {
      target: { value: 'mine' },
    });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Save schedule' }));
    await screen.findByText('The schedule changed since you opened this page');
    expect(screen.queryByText('Failed to save schedule')).not.toBeInTheDocument();
    expect(screen.getByText('Input: elsewhere')).toBeVisible();
    expect(screen.getByText('Retry attempts: 9')).toBeVisible();
    expect(screen.queryByText('Description: Elsewhere')).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Save schedule' }));

    // Assert
    await screen.findByText('Schedule nightly was saved.');
    const [first, second] = getRequestBodies(fetchMock, 'PUT', path);
    expect(first).toMatchObject({
      target: { input: 'mine' },
      loaded: { target: { input: 'run' } },
    });
    expect(second).toMatchObject({
      description: 'Elsewhere',
      target: { input: 'mine', maximumRetryAttempts: 3 },
      loaded: {
        description: 'Elsewhere',
        target: { input: 'elsewhere', maximumRetryAttempts: 9 },
      },
    });
  });

  it('should send to a data stream from the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...routes,
      '/api/kinesis/streams': {
        body: { streams: [{ name: 'orders', arn: STREAM_ARN, status: 'ACTIVE' }] },
      },
      [`PUT ${path}`]: { body: { arn: schedule.arn } },
    });
    renderApp('/eventbridge/schedules/reports/nightly/edit');
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await chooseOption(user, /^Target API/, /Kinesis data stream/);
    await user.click(screen.getByRole('combobox', { name: 'Kinesis stream' }));
    await user.click(await screen.findByRole('option', { name: /orders/ }));
    await user.type(screen.getByRole('textbox', { name: 'Partition key' }), 'order');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save schedule' }));

    // Assert
    await screen.findByText('Schedule nightly was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', path)).toMatchObject([
      { target: { arn: STREAM_ARN, kinesisPartitionKey: 'order' } },
    ]);
  });

  it('should keep a Firehose stream without its list and say that nothing arrives there', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...routes,
      [path]: {
        body: {
          schedule: {
            ...schedule,
            targetKind: 'firehose',
            targetArn: FIREHOSE_ARN,
            target: { ...schedule.target, kind: 'firehose', arn: FIREHOSE_ARN },
          },
        },
      },
      '/api/firehose/streams': { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Gone.') },
      [`PUT ${path}`]: { body: { arn: schedule.arn } },
    });
    renderApp('/eventbridge/schedules/reports/nightly/edit');
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    expect(screen.getByRole('combobox', { name: 'Firehose stream' })).toHaveValue(FIREHOSE_ARN);
    expect(screen.getByText(/nothing arrives there/)).toBeVisible();
    fireEvent.change(screen.getByRole('textbox', { name: /^Record data/ }), {
      target: { value: 'changed' },
    });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save schedule' }));

    // Assert
    await screen.findByText('Schedule nightly was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', path)).toMatchObject([
      { target: { arn: FIREHOSE_ARN, input: 'changed' } },
    ]);
  });

  it('should not offer a Firehose stream, which gets nothing from a schedule', async () => {
    mockApi(routes);
    const user = userEvent.setup();
    renderApp('/eventbridge/schedules/reports/nightly/edit');
    await user.click(await screen.findByRole('button', { name: 'Next' }));

    await user.click(screen.getByRole('button', { name: /^Target API/ }));

    expect(await screen.findByRole('option', { name: /Kinesis data stream/ })).toBeVisible();
    expect(screen.queryByRole('option', { name: /Firehose/ })).not.toBeInTheDocument();
  });

  it('should save the expression and its time zone as the review shows them', async () => {
    // Arrange: the user picks another time zone, somebody else another hour
    const user = userEvent.setup();
    const fetchMock = mockChange({ scheduleExpression: 'cron(0 5 * * ? *)' });
    renderApp('/eventbridge/schedules/reports/nightly/edit');
    await screen.findByLabelText(/^Description/);
    await chooseOption(user, /^Time zone/, /America\/New_York/);
    for (let step = 1; step <= 3; step += 1) {
      await user.click(await screen.findByRole('button', { name: 'Next' }));
    }
    await user.click(await screen.findByRole('button', { name: 'Save schedule' }));

    // Act
    expect(await screen.findByText('Schedule expression: cron(0 5 * * ? *)')).toBeVisible();
    expect(screen.getByText('cron(0 2 * * ? *)')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save schedule' }));

    // Assert
    await screen.findByText('Schedule nightly was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', path)[1]).toMatchObject({
      description: 'Elsewhere',
      scheduleExpression: 'cron(0 2 * * ? *)',
      timeZone: 'America/New_York',
      loaded: { scheduleExpression: 'cron(0 5 * * ? *)', timeZone: 'Europe/Athens' },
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

  it('should put a taken group name on the name field', async () => {
    // Arrange
    mockApi({
      ...routes,
      'POST /api/eventbridge/schedule-groups': {
        status: 409,
        body: errorBody('ConflictException', 'Schedule group reports already exists.'),
      },
    });
    const user = userEvent.setup();
    renderApp('/eventbridge/schedule-groups/create');

    // Act
    await user.type(await screen.findByLabelText('Schedule group name'), 'reports');
    await user.click(screen.getByRole('button', { name: 'Create schedule group' }));

    // Assert
    await waitFor(() =>
      expect(screen.getByLabelText('Schedule group name')).toHaveAccessibleDescription(
        /Schedule group reports already exists\./,
      ),
    );
  });

  it('should say which characters a group name takes', async () => {
    // Arrange
    mockApi(routes);
    const user = userEvent.setup();
    renderApp('/eventbridge/schedule-groups/create');

    // Act
    await user.type(await screen.findByLabelText('Schedule group name'), 'bad name!');
    await user.click(screen.getByRole('button', { name: 'Create schedule group' }));

    // Assert
    expect(
      await screen.findByText(
        'Use only letters, numbers, periods (.), hyphens (-) and underscores (_).',
      ),
    ).toBeInTheDocument();
  });

  it('should ask for the value of a tag, as Scheduler takes none without', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes);
    renderApp('/eventbridge/schedule-groups/create');
    await user.type(await screen.findByLabelText(/^Schedule group name/), 'billing');
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create schedule group' }));

    // Assert
    expect(
      await screen.findByText('Enter a value. Every tag of a schedule group needs one.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', '/api/eventbridge/schedule-groups')).toEqual([]);
  });

  it('should ask for the value of a tag that an existing group gets', async () => {
    // Arrange
    const user = userEvent.setup();
    const groupPath = '/api/eventbridge/schedule-groups/reports';
    const fetchMock = mockApi({
      ...routes,
      [groupPath]: { body: { scheduleGroup: { ...group, tags: {} } } },
      [`${SCHEDULES}?group=reports`]: { body: { schedules: [] } },
      [`PUT ${groupPath}/tags`]: { status: 204 },
    });
    renderApp('/eventbridge/schedule-groups/reports');
    await user.click(await screen.findByRole('tab', { name: 'Tags' }));
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    await user.click(await screen.findByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Enter a value. Every tag of a schedule group needs one.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${groupPath}/tags`)).toEqual([]);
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
