import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import { MetricsWorkspace } from '../metrics/MetricsWorkspace';
import type { GraphedMetric } from '../metrics/metrics-types';

interface AddWidgetModalProps {
  range: MetricTimeRangeId;
  onAdd: (metrics: GraphedMetric[], title: string) => void;
  onDismiss: () => void;
}

/** Add widget (built without a capture): pick metrics for a new line graph widget. */
export function AddWidgetModal({ range: initialRange, onAdd, onDismiss }: AddWidgetModalProps) {
  const [metrics, setMetrics] = useState<GraphedMetric[]>([]);
  const [title, setTitle] = useState('');
  const [range, setRange] = useState(initialRange);
  const defaultTitle = metrics.length === 1 ? (metrics[0]?.metricName ?? '') : 'Untitled graph';

  return (
    <Modal
      visible
      size="max"
      header="Add widget"
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={metrics.length === 0}
              onClick={() => onAdd(metrics, title.trim() || defaultTitle)}
            >
              Create widget
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label={
            <>
              Widget title - <i>optional</i>
            </>
          }
          constraintText="A line graph of the selected metrics."
        >
          <Input
            value={title}
            placeholder={defaultTitle}
            ariaLabel="Widget title"
            onChange={({ detail }) => setTitle(detail.value)}
          />
        </FormField>
        <MetricsWorkspace
          graphedMetrics={metrics}
          onGraphedMetricsChange={setMetrics}
          selectionType="multi"
          range={range}
          onRangeChange={setRange}
          graphAriaLabel="Widget graph"
        />
      </SpaceBetween>
    </Modal>
  );
}
