import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import type { WidgetType } from '../widget-builders';

interface WidgetTypeOption {
  value: WidgetType;
  label: string;
  description: string;
}

const METRIC_WIDGET_TYPES: readonly WidgetTypeOption[] = [
  { value: 'line', label: 'Line', description: 'Compare metrics over time.' },
  { value: 'number', label: 'Number', description: 'Instantly see the latest value of a metric.' },
  { value: 'gauge', label: 'Gauge', description: 'See a value within a range.' },
  { value: 'stacked', label: 'Stacked area', description: 'Compare the total over time.' },
  { value: 'bar', label: 'Bar', description: 'Compare categories of data.' },
  { value: 'pie', label: 'Pie', description: 'See the proportions within the data.' },
  { value: 'table', label: 'Table', description: 'See the data as rows and columns.' },
];

const OTHER_WIDGET_TYPES: readonly WidgetTypeOption[] = [
  { value: 'text', label: 'Text', description: 'Free text with Markdown formatting.' },
  { value: 'alarm', label: 'Alarm status', description: 'The states of the alarms you choose.' },
  { value: 'log', label: 'Logs table', description: 'The results of a Logs Insights query.' },
  { value: 'explorer', label: 'Explorer', description: 'Graph a metric across your resources.' },
  {
    value: 'custom',
    label: 'Custom widget',
    description: 'Show the HTML or Markdown a Lambda function returns.',
  },
];

const ALL_WIDGET_TYPES = [...METRIC_WIDGET_TYPES, ...OTHER_WIDGET_TYPES];

function toTiles(options: readonly WidgetTypeOption[]) {
  return options.map(({ value, label, description }) => ({ value, label, description }));
}

interface AddWidgetModalProps {
  onNext: (type: WidgetType) => void;
  onDismiss: () => void;
}

/** Add widget (built without a capture): choose the widget type, then configure it. */
export function AddWidgetModal({ onNext, onDismiss }: AddWidgetModalProps) {
  const [type, setType] = useState<WidgetType>('line');
  const select = (value: string) => {
    const option = ALL_WIDGET_TYPES.find((candidate) => candidate.value === value);
    if (option) setType(option.value);
  };

  return (
    <Modal
      visible
      size="large"
      header="Add widget"
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => onNext(type)}>
              Next
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Metrics" description="Graph the metrics you choose.">
          <Tiles
            ariaLabel="Metric widget type"
            columns={4}
            value={type}
            items={toTiles(METRIC_WIDGET_TYPES)}
            onChange={({ detail }) => select(detail.value)}
          />
        </FormField>
        <FormField label="Other content">
          <Tiles
            ariaLabel="Other widget type"
            columns={3}
            value={type}
            items={toTiles(OTHER_WIDGET_TYPES)}
            onChange={({ detail }) => select(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
