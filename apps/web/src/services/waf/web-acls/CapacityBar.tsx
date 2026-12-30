import ProgressBar from '@cloudscape-design/components/progress-bar';

import { MAX_CAPACITY } from '../waf-labels';

const PERCENT = 100;

interface CapacityBarProps {
  capacity: number;
  /** The capacity of a rule group; a web ACL has 5000. */
  limit?: number;
}

/** How much of the capacity the rules use, in WCUs. */
export function CapacityBar({ capacity, limit = MAX_CAPACITY }: CapacityBarProps) {
  return (
    <ProgressBar
      ariaLabel="Capacity"
      value={Math.min((capacity / limit) * PERCENT, PERCENT)}
      additionalInfo={`${capacity} / ${limit}`}
    />
  );
}
