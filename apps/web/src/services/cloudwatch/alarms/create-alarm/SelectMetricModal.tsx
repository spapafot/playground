import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { MetricTimeRangeId } from '../../../../components/metric-time-range';
import { MetricsWorkspace } from '../../metrics/MetricsWorkspace';
import type { GraphedMetric } from '../../metrics/metrics-types';

const DEFAULT_RANGE: MetricTimeRangeId = '3h';

interface SelectMetricModalProps {
  initialMetric: GraphedMetric | null;
  onSelect: (metric: GraphedMetric) => void;
  onDismiss: () => void;
}

/** The alarm wizard's "Select metric" dialog: the metrics browser with single selection. */
export function SelectMetricModal({ initialMetric, onSelect, onDismiss }: SelectMetricModalProps) {
  const [selection, setSelection] = useState<GraphedMetric[]>(initialMetric ? [initialMetric] : []);
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const selectedMetric = selection[0];

  return (
    <Modal
      visible
      size="max"
      header="Select metric"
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
              disabled={!selectedMetric}
              onClick={() => selectedMetric && onSelect(selectedMetric)}
            >
              {selectedMetric ? 'Select metric' : 'Select a single metric to continue'}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <MetricsWorkspace
        graphedMetrics={selection}
        onGraphedMetricsChange={setSelection}
        selectionType="single"
        range={range}
        onRangeChange={setRange}
        graphAriaLabel="Select metric graph"
      />
    </Modal>
  );
}
