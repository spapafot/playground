import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { JsonBlock } from '../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../config';
import { resourceHref } from '../components/resource-href';
import { ResourceLink } from '../components/ResourceLink';
import { prettyPrintJson, resourceNameFromArn, TARGET_KIND_LABELS } from '../eventbridge-format';
import type { RuleDetail, RuleTarget, TargetInput } from '../eventbridge-types';
import { TARGET_INPUT_LABELS } from '../rule-wizard/target-input-labels';
import { formatEventAge } from '../targets/delivery-settings';
import { LAUNCH_TYPE_LABELS, type EcsTask } from '../targets/ecs-task-model';

const SETTING_COLUMNS = 3;

function formatEntries(entries: Record<string, string>): string {
  const texts = Object.entries(entries).map(([name, value]) => `${name}: ${value}`);
  return texts.join(', ') || EMPTY_VALUE;
}

function inputItems(input: TargetInput | null): KeyValuePairsProps.Item[] {
  if (!input) return [];
  switch (input.type) {
    case 'path':
      return [{ label: 'Part of the matched event', value: input.path }];
    case 'constant':
      return [
        {
          label: 'Constant (JSON text)',
          value: <JsonBlock label="Constant (JSON text)" text={prettyPrintJson(input.text)} />,
        },
      ];
    case 'transformer':
      return [
        {
          label: 'Input path',
          value: <JsonBlock label="Input path" text={JSON.stringify(input.paths, null, 2)} />,
        },
        { label: 'Template', value: <JsonBlock label="Template" text={input.template} /> },
      ];
  }
}

function ecsTaskItems(task: EcsTask | null): KeyValuePairsProps.Item[] {
  if (!task) return [];
  return [
    { label: 'Task definition', value: resourceNameFromArn(task.taskDefinitionArn) },
    { label: 'Count', value: task.taskCount },
    {
      label: 'Launch type',
      value: task.launchType ? LAUNCH_TYPE_LABELS[task.launchType] : EMPTY_VALUE,
    },
    { label: 'Subnets', value: task.subnets.join(', ') || EMPTY_VALUE },
    { label: 'Security groups', value: task.securityGroups.join(', ') || EMPTY_VALUE },
    { label: 'Auto-assign public IP', value: task.assignPublicIp ? 'Yes' : 'No' },
  ];
}

/** The ARN has a column of its own, so a target without a page shows only its name. */
function TargetName({ arn }: { arn: string }) {
  return resourceHref(arn) ? <ResourceLink arn={arn} /> : resourceNameFromArn(arn);
}

function settingItems(target: RuleTarget): KeyValuePairsProps.Item[] {
  const { http, sqsMessageGroupId, kinesisPartitionKeyPath } = target;
  return [
    { label: 'Maximum age of event', value: formatEventAge(target.maximumEventAgeInSeconds) },
    { label: 'Retry attempts', value: target.maximumRetryAttempts },
    { label: 'Dead-letter queue', value: <ResourceLink arn={target.deadLetterQueueArn} /> },
    ...(sqsMessageGroupId ? [{ label: 'Message group ID', value: sqsMessageGroupId }] : []),
    ...(kinesisPartitionKeyPath
      ? [{ label: 'Partition key path', value: kinesisPartitionKeyPath }]
      : []),
    ...ecsTaskItems(target.ecsTask),
    ...(http
      ? [
          { label: 'Path parameters', value: http.pathParameters.join(', ') || EMPTY_VALUE },
          { label: 'Header parameters', value: formatEntries(http.headers) },
          { label: 'Query string parameters', value: formatEntries(http.queryStrings) },
        ]
      : []),
    ...inputItems(target.input),
  ];
}

/** The targets of the rule, and under them the settings that don't fit in the table. */
export function TargetsTab({ rule, onEdit }: { rule: RuleDetail; onEdit: () => void }) {
  return (
    <SpaceBetween size="l">
      <Table<RuleTarget>
        items={rule.targets}
        trackBy="id"
        ariaLabels={{ tableLabel: 'Targets' }}
        header={
          <Header
            counter={`(${rule.targets.length})`}
            actions={<Button onClick={onEdit}>Edit</Button>}
          >
            Targets
          </Header>
        }
        columnDefinitions={[
          { id: 'id', header: 'ID', cell: (target) => target.id },
          {
            id: 'type',
            header: 'Target type',
            cell: (target) => TARGET_KIND_LABELS[target.kind],
          },
          {
            id: 'target',
            header: 'Target',
            cell: (target) => <TargetName arn={target.arn} />,
            isRowHeader: true,
          },
          {
            id: 'input',
            header: 'Input',
            cell: (target) => TARGET_INPUT_LABELS[target.input?.type ?? 'event'],
          },
          { id: 'role', header: 'Role', cell: (target) => <ResourceLink arn={target.roleArn} /> },
          {
            id: 'arn',
            header: 'ARN',
            cell: (target) => <CopyableValue label="ARN" value={target.arn} />,
          },
        ]}
        empty={
          <EmptyState
            title="No targets"
            description="This rule has no targets."
            action={<Button onClick={onEdit}>Edit</Button>}
          />
        }
      />
      {rule.targets.map((target) => (
        <ExpandableSection
          key={target.id}
          variant="container"
          headerText={`Additional settings of ${target.id}`}
        >
          <KeyValuePairs columns={SETTING_COLUMNS} items={settingItems(target)} />
        </ExpandableSection>
      ))}
    </SpaceBetween>
  );
}
