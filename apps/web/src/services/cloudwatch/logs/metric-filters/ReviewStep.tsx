import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { EMPTY_VALUE } from '../../../../config';
import type { MetricFilterDraft } from './metric-filter-form';

interface ReviewStepProps {
  draft: MetricFilterDraft;
  onEditStep: (stepIndex: number) => void;
}

function orEmpty(value: string): string {
  return value.trim() || EMPTY_VALUE;
}

/** Step 3: what will be saved, with a way back to each step. */
export function ReviewStep({ draft, onEditStep }: ReviewStepProps) {
  const dimensions = draft.dimensions
    .map((dimension) => `${dimension.key.trim()} = ${dimension.value.trim()}`)
    .join(', ');

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" actions={<Button onClick={() => onEditStep(0)}>Edit</Button>}>
            Step 1: Define pattern
          </Header>
        }
      >
        <KeyValuePairs items={[{ label: 'Filter pattern', value: orEmpty(draft.filterPattern) }]} />
      </Container>
      <Container
        header={
          <Header variant="h2" actions={<Button onClick={() => onEditStep(1)}>Edit</Button>}>
            Step 2: Assign metric
          </Header>
        }
      >
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Filter name', value: orEmpty(draft.name) },
            { label: 'Metric namespace', value: orEmpty(draft.metricNamespace) },
            { label: 'Metric name', value: orEmpty(draft.metricName) },
            { label: 'Metric value', value: orEmpty(draft.metricValue) },
            { label: 'Default value', value: orEmpty(draft.defaultValue) },
            { label: 'Unit', value: orEmpty(draft.unit) },
            { label: 'Dimensions', value: orEmpty(dimensions) },
          ]}
        />
      </Container>
    </SpaceBetween>
  );
}
