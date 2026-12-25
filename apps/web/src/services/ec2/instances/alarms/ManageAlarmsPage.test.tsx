import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import type { AlarmSummary } from '../../../cloudwatch/alarms/alarms-types';
import {
  cloudwatchApiUrls,
  createAlarm,
  createSeries,
  TOPIC_ARN,
} from '../../../cloudwatch/cloudwatch-test-data';
import { ec2Paths } from '../../ec2-paths';
import { createInstanceDetail, INSTANCE_ID, instancesApiUrls } from '../instances-test-data';

type User = ReturnType<typeof userEvent.setup>;

const STOP_ARN = 'arn:aws:automate:us-east-1:ec2:stop';
const LAMBDA_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:on-alarm';

function createInstanceAlarm(name: string, overrides: Partial<AlarmSummary> = {}): AlarmSummary {
  return createAlarm(name, {
    namespace: 'AWS/EC2',
    metricName: 'CPUUtilization',
    dimensions: [{ name: 'InstanceId', value: INSTANCE_ID }],
    ...overrides,
  });
}

function mockAlarmApi(alarms: AlarmSummary[] = [], overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail() } },
    [instancesApiUrls.setting(INSTANCE_ID, 'metrics?range=1h')]: { body: { metrics: [] } },
    [cloudwatchApiUrls.alarms]: { body: { alarms } },
    [cloudwatchApiUrls.snsTopics]: { body: { topics: [{ name: 'alerts', arn: TOPIC_ARN }] } },
    [cloudwatchApiUrls.metricData]: { body: { series: [createSeries('CPUUtilization')] } },
    [cloudwatchApiUrls.dashboards]: { body: { dashboards: [] } },
    [`POST ${cloudwatchApiUrls.alarms}`]: {
      status: 201,
      body: { alarm: createInstanceAlarm('new-alarm') },
    },
    ...overrides,
  });
}

function selectTrigger(label: RegExp): HTMLElement {
  const trigger = screen
    .getAllByRole('button', { name: label })
    .find((button) => button.hasAttribute('aria-haspopup'));
  if (!trigger) throw new Error(`No select ${String(label)}`);
  return trigger;
}

async function choose(user: User, label: RegExp, option: string): Promise<void> {
  await user.click(selectTrigger(label));
  await user.click(await screen.findByRole('option', { name: option }));
}

async function replace(user: User, field: HTMLElement, text: string): Promise<void> {
  await user.clear(field);
  await user.type(field, text);
}

async function submit(user: User, name: 'Create' | 'Update'): Promise<void> {
  const button = screen.getByRole('button', { name });
  await waitFor(() => expect(button).toBeEnabled());
  await user.click(button);
}

describe('ManageAlarmsPage', () => {
  describe('Create an alarm', () => {
    it('should create an alarm that stops the instance and notifies a topic', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockAlarmApi();
      renderApp(ec2Paths.manageInstanceAlarms(INSTANCE_ID));

      // Act
      await user.click(await screen.findByRole('checkbox', { name: 'Alarm notification' }));
      await choose(user, /^SNS topic/, 'alerts');
      await user.click(screen.getByRole('checkbox', { name: 'Alarm action' }));
      await choose(user, /^Action/, 'Stop');
      await replace(user, screen.getByRole('textbox', { name: /^Percent/ }), '90.5');
      await replace(user, screen.getByRole('textbox', { name: /^Consecutive period/ }), '2');
      await submit(user, 'Create');

      // Assert
      const name = `awsec2-${INSTANCE_ID}-GreaterThanOrEqualToThreshold-CPUUtilization`;
      expect(
        await screen.findByText(`Successfully created alarm ${name} for ${INSTANCE_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.alarms)).toEqual([
        {
          name,
          namespace: 'AWS/EC2',
          metricName: 'CPUUtilization',
          dimensions: [{ name: 'InstanceId', value: INSTANCE_ID }],
          statistic: 'Average',
          period: 300,
          evaluationPeriods: 2,
          datapointsToAlarm: 2,
          comparisonOperator: 'GreaterThanOrEqualToThreshold',
          threshold: 90.5,
          treatMissingData: 'missing',
          alarmActions: [TOPIC_ARN, STOP_ARN],
          okActions: [],
          insufficientDataActions: [],
        },
      ]);
    });

    it('should warn that the emulator really terminates the instance', async () => {
      // Arrange
      const user = userEvent.setup();
      mockAlarmApi();
      renderApp(ec2Paths.manageInstanceAlarms(INSTANCE_ID));

      // Act
      await user.click(await screen.findByRole('checkbox', { name: 'Alarm action' }));
      await choose(user, /^Action/, 'Terminate');

      // Assert
      expect(screen.getByText(/The emulator really terminates the instance/)).toBeInTheDocument();
    });

    it('should delete the new topic again when the alarm is refused', async () => {
      // Arrange
      const user = userEvent.setup();
      const newTopicArn = 'arn:aws:sns:us-east-1:000000000000:cpu-alerts';
      const fetchMock = mockAlarmApi([], {
        [`POST ${cloudwatchApiUrls.snsTopics}`]: { status: 201, body: { arn: newTopicArn } },
        [`DELETE /api/sns/topics/${encodeURIComponent(newTopicArn)}`]: { status: 204 },
        [`POST ${cloudwatchApiUrls.alarms}`]: {
          status: 400,
          body: errorBody('ValidationError', 'The alarm was refused'),
        },
      });
      renderApp(ec2Paths.manageInstanceAlarms(INSTANCE_ID));

      // Act
      await user.click(await screen.findByRole('checkbox', { name: 'Alarm notification' }));
      await choose(user, /^SNS topic/, 'Create a new topic');
      await user.type(screen.getByRole('textbox', { name: /^Topic name/ }), 'cpu-alerts');
      await submit(user, 'Create');

      // Assert
      expect(await screen.findByText('The alarm was refused')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.snsTopics)).toEqual([
        { name: 'cpu-alerts' },
      ]);
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/sns/topics/${encodeURIComponent(newTopicArn)}`,
        expect.objectContaining({ method: 'DELETE' }),
      );
    });

    it('should show what is wrong with each field and send nothing', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockAlarmApi([createInstanceAlarm('taken')]);
      renderApp(ec2Paths.manageInstanceAlarms(INSTANCE_ID));

      // Act
      await user.click(await screen.findByRole('checkbox', { name: 'Alarm notification' }));
      await choose(user, /^Type of data to sample/, 'Network in');
      await replace(user, screen.getByRole('textbox', { name: /^Consecutive period/ }), '300');
      await replace(user, screen.getByRole('textbox', { name: /^Alarm name/ }), 'taken');
      await submit(user, 'Create');

      // Assert
      expect(screen.getByText('Select an SNS topic.')).toBeInTheDocument();
      expect(screen.getByText('Enter a number.')).toBeInTheDocument();
      expect(screen.getByText('The periods can cover up to 1 day together.')).toBeInTheDocument();
      expect(screen.getByText(/An alarm named taken already exists/)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.alarms)).toEqual([]);
    });

    it('should start with the metric of a status check alarm', async () => {
      // Arrange
      const user = userEvent.setup();
      mockAlarmApi();
      renderApp(ec2Paths.instance(INSTANCE_ID));

      // Act
      await user.click(await screen.findByRole('tab', { name: 'Status and alarms' }));
      const checks = screen.getByRole('heading', { name: /^Status checks/ });
      const actions = screen
        .getAllByRole('button', { name: 'Actions' })
        .find((button) => checks.compareDocumentPosition(button) & 4);
      if (!actions) throw new Error('No Actions menu in Status checks');
      await user.click(actions);
      await user.click(screen.getByRole('menuitem', { name: 'Create status check alarm' }));

      // Assert
      expect(await screen.findByRole('textbox', { name: /^Alarm name/ })).toHaveValue(
        `awsec2-${INSTANCE_ID}-GreaterThanOrEqualToThreshold-StatusCheckFailed`,
      );
      expect(screen.getByRole('textbox', { name: /^Count/ })).toHaveValue('0.99');
    });
  });

  describe('Edit an alarm', () => {
    it('should keep the settings and actions the page does not show', async () => {
      // Arrange
      const user = userEvent.setup();
      const alarm = createInstanceAlarm('busy', {
        description: 'Too busy',
        treatMissingData: 'breaching',
        alarmActions: [LAMBDA_ARN, TOPIC_ARN, STOP_ARN],
        okActions: [TOPIC_ARN],
      });
      const fetchMock = mockAlarmApi([alarm, createAlarm('other-service')], {
        [`PUT ${cloudwatchApiUrls.alarm('busy')}`]: { body: { alarm } },
      });
      renderApp(ec2Paths.manageInstanceAlarms(INSTANCE_ID));

      // Act
      await user.click(await screen.findByRole('radio', { name: /^Edit an alarm/ }));
      await user.click(selectTrigger(/^Search for alarm/));
      expect(screen.queryByRole('option', { name: 'other-service' })).not.toBeInTheDocument();
      await user.click(await screen.findByRole('option', { name: 'busy' }));
      await user.click(screen.getByRole('checkbox', { name: 'Alarm action' }));
      await replace(user, screen.getByRole('textbox', { name: /^Percent/ }), '55');
      await submit(user, 'Update');

      // Assert
      expect(
        await screen.findByText(`Successfully updated alarm busy for ${INSTANCE_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', cloudwatchApiUrls.alarm('busy'))).toEqual([
        expect.objectContaining({
          description: 'Too busy',
          treatMissingData: 'breaching',
          threshold: 55,
          alarmActions: [LAMBDA_ARN, TOPIC_ARN],
          okActions: [TOPIC_ARN],
          // The API changes only what differs from what the page showed
          loaded: expect.objectContaining({
            description: 'Too busy',
            threshold: alarm.threshold,
            alarmActions: [LAMBDA_ARN, TOPIC_ARN, STOP_ARN],
          }) as unknown,
        }),
      ]);
    });

    it('should send an alarm on a percentile to CloudWatch', async () => {
      // Arrange
      mockAlarmApi([createInstanceAlarm('p99-cpu', { statistic: 'p99' })]);

      // Act
      renderApp(ec2Paths.manageInstanceAlarms(INSTANCE_ID, { alarm: 'p99-cpu' }));

      // Assert
      expect(await screen.findByRole('link', { name: 'Edit in CloudWatch' })).toHaveAttribute(
        'href',
        '/cloudwatch/alarms/p99-cpu/edit',
      );
      expect(screen.getByRole('button', { name: 'Update' })).toBeDisabled();
    });
  });

  describe('Add to dashboard', () => {
    it('should append the graph to the widgets of the chosen dashboard', async () => {
      // Arrange
      const user = userEvent.setup();
      const textWidget = { type: 'text', x: 0, y: 0, width: 24, height: 3, properties: {} };
      const dashboard = { name: 'ops', arn: 'arn:aws:cloudwatch::000000000000:dashboard/ops' };
      const fetchMock = mockAlarmApi([], {
        [cloudwatchApiUrls.dashboards]: {
          body: { dashboards: [{ ...dashboard, lastModified: null, size: null }] },
        },
        [cloudwatchApiUrls.dashboard('ops')]: {
          body: { dashboard: { ...dashboard, body: JSON.stringify({ widgets: [textWidget] }) } },
        },
        [`PUT ${cloudwatchApiUrls.dashboard('ops')}`]: { body: { validationMessages: [] } },
      });
      renderApp(ec2Paths.manageInstanceAlarms(INSTANCE_ID));

      // Act
      await user.click(await screen.findByRole('button', { name: 'Add to dashboard' }));
      await choose(user, /^Dashboard/, 'ops');
      const dialog = screen.getByRole('dialog', { name: 'Add to dashboard' });
      await user.click(within(dialog).getByRole('button', { name: 'Add to dashboard' }));

      // Assert
      expect(await screen.findByText(/Successfully added the graph to dashboard/)).toBeVisible();
      const [saved] = getRequestBodies(fetchMock, 'PUT', cloudwatchApiUrls.dashboard('ops'));
      const { widgets } = JSON.parse((saved as { body: string }).body) as { widgets: unknown[] };
      expect(widgets).toEqual([
        textWidget,
        expect.objectContaining({
          type: 'metric',
          x: 0,
          y: 3,
          properties: expect.objectContaining({
            title: `CPU utilization (${INSTANCE_ID})`,
            metrics: [
              [
                'AWS/EC2',
                'CPUUtilization',
                'InstanceId',
                INSTANCE_ID,
                { stat: 'Average', period: 300 },
              ],
            ],
          }) as unknown,
        }),
      ]);
    });

    it('should keep a widget that somebody adds while the graph is saved', async () => {
      // Arrange
      const user = userEvent.setup();
      const dashboard = { name: 'ops', arn: 'arn:aws:cloudwatch::000000000000:dashboard/ops' };
      const textWidget = { type: 'text', x: 0, y: 0, width: 24, height: 3, properties: {} };
      const [before, after] = [[], [textWidget]].map((widgets) => ({
        dashboard: { ...dashboard, body: JSON.stringify({ widgets }) },
      }));
      const fetchMock = mockAlarmApi([], {
        [cloudwatchApiUrls.dashboards]: {
          body: { dashboards: [{ ...dashboard, lastModified: null, size: null }] },
        },
        ...changedElsewhere({
          read: cloudwatchApiUrls.dashboard('ops'),
          save: `PUT ${cloudwatchApiUrls.dashboard('ops')}`,
          before,
          after,
          saved: { body: { validationMessages: [] } },
        }),
      });
      renderApp(ec2Paths.manageInstanceAlarms(INSTANCE_ID));
      await user.click(await screen.findByRole('button', { name: 'Add to dashboard' }));
      await choose(user, /^Dashboard/, 'ops');
      const dialog = screen.getByRole('dialog', { name: 'Add to dashboard' });
      const confirm = within(dialog).getByRole('button', { name: 'Add to dashboard' });

      // Act
      await user.click(confirm);
      expect(await within(dialog).findByText(/It changed since you opened/)).toBeVisible();
      await user.click(confirm);

      // Assert
      expect(await screen.findByText(/Successfully added the graph to dashboard/)).toBeVisible();
      const [refused, saved] = getRequestBodies(
        fetchMock,
        'PUT',
        cloudwatchApiUrls.dashboard('ops'),
      ) as { body: string; loaded: string }[];
      expect(refused?.loaded).toBe(before?.dashboard.body);
      expect(saved?.loaded).toBe(after?.dashboard.body);
      expect((JSON.parse(saved?.body ?? '{}') as { widgets: unknown[] }).widgets).toEqual([
        textWidget,
        expect.objectContaining({ type: 'metric' }),
      ]);
    });
  });

  it('should say that a missing instance does not exist', async () => {
    // Arrange
    mockAlarmApi([], {
      [instancesApiUrls.detail(INSTANCE_ID)]: {
        status: 404,
        body: errorBody('InvalidInstanceID.NotFound', 'No instance'),
      },
    });

    // Act
    renderApp(ec2Paths.manageInstanceAlarms(INSTANCE_ID));

    // Assert
    expect(await screen.findByText('Instance not found')).toBeInTheDocument();
  });
});
