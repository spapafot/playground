import Container from '@cloudscape-design/components/container';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { JsonBlock } from '../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../config';
import { ReviewStepHeader } from '../components/ReviewStepHeader';
import { RuleStatus } from '../components/RuleStatus';
import { prettyPrintJson, TARGET_KIND_LABELS } from '../eventbridge-format';
import { resourceNameFromArn } from '../../resource-pages';
import { formatRoleChoice } from '../service-roles/format-role-choice';
import { hasRole, type RuleTargetDraft } from './rule-target-model';
import { buildScheduleExpression, type RuleWizardValues, STEP_INDEX } from './rule-wizard-model';
import { TARGET_INPUT_LABELS } from './target-input-labels';

const INPUT_COLUMN_MIN_WIDTH_PX = 130;

interface ReviewStepProps {
  values: RuleWizardValues;
  stepTitles: string[];
  onEdit: (stepIndex: number) => void;
}

export function ReviewStep({ values, stepTitles, onEdit }: ReviewStepProps) {
  const headerProps = { stepTitles, onEdit };
  const tagRows = values.tags.map((tag) => ({ key: tag.key.trim(), value: tag.value }));

  return (
    <SpaceBetween size="l">
      <Container header={<ReviewStepHeader stepIndex={STEP_INDEX.ruleDetail} {...headerProps} />}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Name', value: values.name.trim() || EMPTY_VALUE },
            { label: 'Description', value: values.description.trim() || EMPTY_VALUE },
            { label: 'Event bus', value: values.eventBusName },
            {
              label: 'Rule type',
              value: values.ruleKind === 'pattern' ? 'Rule with an event pattern' : 'Schedule',
            },
            {
              label: 'Status',
              value: <RuleStatus state={values.enabled ? 'ENABLED' : 'DISABLED'} />,
            },
          ]}
        />
      </Container>
      <Container header={<ReviewStepHeader stepIndex={STEP_INDEX.trigger} {...headerProps} />}>
        {values.ruleKind === 'pattern' ? (
          <KeyValuePairs
            items={[
              {
                label: 'Event pattern',
                value: (
                  <JsonBlock label="Event pattern" text={prettyPrintJson(values.eventPattern)} />
                ),
              },
            ]}
          />
        ) : (
          <KeyValuePairs
            items={[{ label: 'Schedule expression', value: buildScheduleExpression(values) }]}
          />
        )}
      </Container>
      <Container header={<ReviewStepHeader stepIndex={STEP_INDEX.targets} {...headerProps} />}>
        <Table<RuleTargetDraft>
          variant="borderless"
          wrapLines
          items={values.targets}
          trackBy="key"
          ariaLabels={{ tableLabel: 'Targets' }}
          columnDefinitions={[
            {
              id: 'type',
              header: 'Target type',
              cell: (target) => (target.kind ? TARGET_KIND_LABELS[target.kind] : EMPTY_VALUE),
            },
            {
              id: 'target',
              header: 'Target',
              cell: (target) => resourceNameFromArn(target.arn.trim()) || EMPTY_VALUE,
            },
            { id: 'arn', header: 'ARN', cell: (target) => target.arn.trim() || EMPTY_VALUE },
            {
              id: 'input',
              header: 'Input',
              minWidth: INPUT_COLUMN_MIN_WIDTH_PX,
              cell: (target) => TARGET_INPUT_LABELS[target.inputType],
            },
            {
              id: 'role',
              header: 'Role',
              cell: (target) => (hasRole(target) ? formatRoleChoice(target.role) : EMPTY_VALUE),
            },
            {
              id: 'deadLetterQueue',
              header: 'Dead-letter queue',
              cell: ({ delivery }) =>
                delivery.usesDeadLetterQueue
                  ? resourceNameFromArn(delivery.deadLetterQueueArn.trim())
                  : EMPTY_VALUE,
            },
          ]}
        />
      </Container>
      <Container header={<ReviewStepHeader stepIndex={STEP_INDEX.tags} {...headerProps} />}>
        <Table
          variant="borderless"
          items={tagRows}
          trackBy="key"
          ariaLabels={{ tableLabel: 'Tags' }}
          columnDefinitions={[
            { id: 'key', header: 'Key', cell: (tag) => tag.key },
            { id: 'value', header: 'Value', cell: (tag) => tag.value || EMPTY_VALUE },
          ]}
          empty={
            <EmptyState title="No tags" description="No tags associated with this resource." />
          }
        />
      </Container>
    </SpaceBetween>
  );
}
