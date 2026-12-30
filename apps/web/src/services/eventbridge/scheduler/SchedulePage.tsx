import Button from '@cloudscape-design/components/button';
import type { KeyValuePairsProps } from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { JsonBlock } from '../../../components/JsonBlock';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { DetailPairs } from '../components/DetailPairs';
import { ResourceLink } from '../components/ResourceLink';
import { ResourcePage } from '../components/ResourcePage';
import { RuleStatus } from '../components/RuleStatus';
import { prettyPrintJson, TARGET_KIND_LABELS } from '../eventbridge-format';
import { eventbridgePaths } from '../eventbridge-paths';
import { formatEventAge } from '../targets/delivery-settings';
import { LAUNCH_TYPE_LABELS } from '../targets/ecs-task-model';
import { FirehoseTargetAlert } from './FirehoseTargetAlert';
import { useDeleteSchedule, useSchedule } from './scheduler-queries';
import type { ScheduleDetail, ScheduleTarget } from './scheduler-types';
import { useScheduleStateToggle } from './use-schedule-state-toggle';

function detailItems(schedule: ScheduleDetail): KeyValuePairsProps.Item[] {
  return [
    { label: 'Schedule name', value: schedule.name },
    { label: 'Status', value: <RuleStatus state={schedule.state} /> },
    {
      label: 'Schedule ARN',
      value: <CopyableValue label="Schedule ARN" value={schedule.arn} />,
    },
    { label: 'Description', value: schedule.description ?? EMPTY_VALUE },
    {
      label: 'Schedule group',
      value: (
        <RouterLink href={eventbridgePaths.scheduleGroup(schedule.groupName)}>
          {schedule.groupName}
        </RouterLink>
      ),
    },
    {
      label: 'Action after completion',
      value: schedule.actionAfterCompletion === 'DELETE' ? 'Delete' : 'None',
    },
    { label: 'Created', value: formatDateTime(schedule.createdAt) },
    { label: 'Last modified', value: formatDateTime(schedule.modifiedAt) },
  ];
}

function scheduleItems(schedule: ScheduleDetail): KeyValuePairsProps.Item[] {
  return [
    { label: 'Schedule expression', value: schedule.scheduleExpression },
    { label: 'Time zone', value: schedule.timeZone },
    {
      label: 'Flexible time window',
      value:
        schedule.flexibleWindowMinutes === null
          ? 'Off'
          : `${schedule.flexibleWindowMinutes} minutes`,
    },
    { label: 'Start date and time', value: formatDateTime(schedule.startAt) },
    { label: 'End date and time', value: formatDateTime(schedule.endAt) },
  ];
}

function targetItems(target: ScheduleTarget): KeyValuePairsProps.Item[] {
  const optional: Array<[string, string | null | undefined]> = [
    ['Message group ID', target.sqsMessageGroupId],
    ['Partition key', target.kinesisPartitionKey],
    ['Detail type', target.event?.detailType],
    ['Source', target.event?.source],
    ['Task definition', target.ecsTask?.taskDefinitionArn],
    ['Launch type', target.ecsTask?.launchType && LAUNCH_TYPE_LABELS[target.ecsTask.launchType]],
  ];
  return [
    { label: 'Target type', value: TARGET_KIND_LABELS[target.kind] },
    { label: 'Target', value: <ResourceLink arn={target.arn} /> },
    { label: 'Execution role', value: <ResourceLink arn={target.roleArn} /> },
    ...optional.flatMap(([label, value]) => (value ? [{ label, value }] : [])),
    {
      label: 'Input',
      value: target.input ? (
        <JsonBlock label="Input" text={prettyPrintJson(target.input)} showCopyButton />
      ) : (
        EMPTY_VALUE
      ),
    },
  ];
}

function ScheduleTabs({ schedule }: { schedule: ScheduleDetail }) {
  const { target } = schedule;
  return (
    <Tabs
      ariaLabel="Schedule settings"
      tabs={[
        {
          id: 'schedule',
          label: 'Schedule',
          content: <DetailPairs title="Schedule" items={scheduleItems(schedule)} />,
        },
        {
          id: 'target',
          label: 'Target',
          content: (
            <SpaceBetween size="l">
              {target.kind === 'firehose' && <FirehoseTargetAlert />}
              <DetailPairs title="Target" items={targetItems(target)} />
            </SpaceBetween>
          ),
        },
        {
          id: 'retry-policy',
          label: 'Retry policy',
          content: (
            <DetailPairs
              title="Retry policy"
              items={[
                {
                  label: 'Maximum age of event',
                  value: formatEventAge(target.maximumEventAgeInSeconds),
                },
                { label: 'Retry attempts', value: target.maximumRetryAttempts },
              ]}
            />
          ),
        },
        {
          id: 'dead-letter-queue',
          label: 'Dead-letter queue',
          content: (
            <DetailPairs
              title="Dead-letter queue"
              items={[
                {
                  label: 'Amazon SQS queue',
                  value: <ResourceLink arn={target.deadLetterQueueArn} />,
                },
              ]}
            />
          ),
        },
        {
          id: 'encryption',
          label: 'Encryption',
          content: (
            <DetailPairs
              title="Encryption"
              items={[{ label: 'AWS KMS key', value: schedule.kmsKeyArn ?? 'AWS owned key' }]}
            />
          ),
        },
      ]}
    />
  );
}

/** Built without a capture. */
export function SchedulePage() {
  const { group = '', name = '' } = useParams();
  const navigate = useNavigate();
  const query = useSchedule({ groupName: group, name });
  const deletion = useDeleteSchedule();
  const stateToggle = useScheduleStateToggle();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  return (
    <>
      <ResourcePage
        resourceType="schedule"
        name={name}
        query={query}
        backHref={eventbridgePaths.schedules}
        backText="Schedules"
        renderActions={(schedule) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button loading={stateToggle.isPending} onClick={() => stateToggle.toggle(schedule)}>
              {schedule.state === 'ENABLED' ? 'Disable' : 'Enable'}
            </Button>
            <Button onClick={() => navigate(eventbridgePaths.editSchedule(group, name))}>
              Edit
            </Button>
            <Button onClick={() => setIsDeleteOpen(true)}>Delete</Button>
          </SpaceBetween>
        )}
      >
        {(schedule) => (
          <SpaceBetween size="l">
            <DetailPairs title="Schedule detail" items={detailItems(schedule)} />
            <ScheduleTabs schedule={schedule} />
          </SpaceBetween>
        )}
      </ResourcePage>
      {isDeleteOpen && (
        <DeleteResourceModal
          resourceType="schedule"
          name={name}
          deletion={deletion}
          variables={{ groupName: group, name }}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={() => navigate(eventbridgePaths.schedules)}
        />
      )}
    </>
  );
}
