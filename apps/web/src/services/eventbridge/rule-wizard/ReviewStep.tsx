import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { JsonBlock } from '../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../config';
import { RuleStatus } from '../components/RuleStatus';
import { prettyPrintJson, resourceNameFromArn, TARGET_KIND_LABELS } from '../eventbridge-format';
import {
  buildScheduleExpression,
  type RuleWizardValues,
  STEP_INDEX,
  type TargetDraft,
} from './rule-wizard-model';

interface ReviewStepProps {
  values: RuleWizardValues;
  stepTitles: string[];
  onEdit: (stepIndex: number) => void;
}

function StepHeader({
  stepIndex,
  stepTitles,
  onEdit,
}: {
  stepIndex: number;
  stepTitles: string[];
  onEdit: (stepIndex: number) => void;
}) {
  const stepTitle = stepTitles[stepIndex] ?? '';
  return (
    <Header
      variant="h3"
      actions={
        <Button
          formAction="none"
          ariaLabel={`Edit step ${stepIndex + 1}`}
          onClick={() => onEdit(stepIndex)}
        >
          Edit
        </Button>
      }
    >
      Step {stepIndex + 1}: {stepTitle}
    </Header>
  );
}

export function ReviewStep({ values, stepTitles, onEdit }: ReviewStepProps) {
  const headerProps = { stepTitles, onEdit };
  const tagRows = values.tags.map((tag) => ({ key: tag.key.trim(), value: tag.value }));

  return (
    <SpaceBetween size="l">
      <Container header={<StepHeader stepIndex={STEP_INDEX.ruleDetail} {...headerProps} />}>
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
      <Container header={<StepHeader stepIndex={STEP_INDEX.trigger} {...headerProps} />}>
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
      <Container header={<StepHeader stepIndex={STEP_INDEX.targets} {...headerProps} />}>
        <Table<TargetDraft>
          variant="borderless"
          wrapLines
          items={values.targets}
          trackBy="key"
          ariaLabels={{ tableLabel: 'Targets' }}
          columnDefinitions={[
            {
              id: 'type',
              header: 'Target type',
              cell: (target) => (target.type ? TARGET_KIND_LABELS[target.type] : EMPTY_VALUE),
            },
            {
              id: 'target',
              header: 'Target',
              cell: (target) => resourceNameFromArn(target.arn.trim()) || EMPTY_VALUE,
            },
            { id: 'arn', header: 'ARN', cell: (target) => target.arn.trim() || EMPTY_VALUE },
            {
              id: 'messageGroupId',
              header: 'Message group ID',
              cell: (target) => target.messageGroupId.trim() || EMPTY_VALUE,
            },
          ]}
        />
      </Container>
      <Container header={<StepHeader stepIndex={STEP_INDEX.tags} {...headerProps} />}>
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
