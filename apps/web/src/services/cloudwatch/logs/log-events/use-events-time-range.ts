import { useState } from 'react';

import type { TimeRange } from '../logs-types';
import { toTimeRange, type AbsoluteRange } from './log-events-model';

export interface EventsTimeRange {
  /** A quick range id, or null for none or a custom range. */
  rangeId: string | null;
  customRange: AbsoluteRange | null;
  /** What the event queries send. */
  range: TimeRange;
  selectQuickRange: (rangeId: string | null) => void;
  selectCustomRange: (customRange: AbsoluteRange) => void;
  /** Moves a quick range forward to end now; a custom range stays as it is. Answers the range. */
  refreshRange: () => TimeRange;
}

/** The time range of the log events and search pages: Clear, a quick range or Custom. */
export function useEventsTimeRange(): EventsTimeRange {
  const [rangeId, setRangeId] = useState<string | null>(null);
  const [customRange, setCustomRange] = useState<AbsoluteRange | null>(null);
  const [range, setRange] = useState<TimeRange>({});

  function selectQuickRange(nextRangeId: string | null): void {
    setRangeId(nextRangeId);
    setCustomRange(null);
    setRange(toTimeRange(nextRangeId));
  }

  function selectCustomRange(nextRange: AbsoluteRange): void {
    setRangeId(null);
    setCustomRange(nextRange);
    setRange({ startTime: nextRange.startTime, endTime: nextRange.endTime });
  }

  function refreshRange(): TimeRange {
    if (customRange) return range;
    const nextRange = toTimeRange(rangeId);
    setRange(nextRange);
    return nextRange;
  }

  return { rangeId, customRange, range, selectQuickRange, selectCustomRange, refreshRange };
}
