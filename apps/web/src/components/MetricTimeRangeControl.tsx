import SegmentedControl from '@cloudscape-design/components/segmented-control';

import {
  METRIC_TIME_RANGES,
  isMetricTimeRangeId,
  type MetricTimeRangeId,
} from './metric-time-range';

interface MetricTimeRangeControlProps {
  value: MetricTimeRangeId;
  onChange: (value: MetricTimeRangeId) => void;
  /** The ranges a screen offers, in order; all of them by default. */
  options?: readonly MetricTimeRangeId[];
  label?: string;
}

/** The "1h 3h 12h 1d 3d 1w" range buttons above the console's metric graphs. */
export function MetricTimeRangeControl({
  value,
  onChange,
  options,
  label = 'Time range',
}: MetricTimeRangeControlProps) {
  const ranges = METRIC_TIME_RANGES.filter((range) => !options || options.includes(range.id));
  return (
    <SegmentedControl
      label={label}
      selectedId={value}
      options={ranges.map((range) => ({
        id: range.id,
        text: range.label,
        ariaLabel: range.ariaLabel,
      }))}
      onChange={({ detail }) => {
        if (isMetricTimeRangeId(detail.selectedId)) {
          onChange(detail.selectedId);
        }
      }}
    />
  );
}
