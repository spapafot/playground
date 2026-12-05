import { useState } from 'react';

import { useHealth } from '../../../api/queries';
import { DEFAULT_ACCOUNT_ID, DEFAULT_REGION } from '../../../config';
import type { SampleEventContext } from './rule-wizard-model';

/** The console writes event times without milliseconds, for example 2026-11-14T13:42:19Z. */
function nowWithoutMilliseconds(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Account, region, ID and time for the sample event. The ID and time are made once, when the
 * wizard opens; account and region come from the connection, falling back to the defaults.
 */
export function useSampleEventContext(): SampleEventContext {
  const { data: health } = useHealth();
  const accountId = health?.accountId ?? DEFAULT_ACCOUNT_ID;
  const region = health?.region ?? DEFAULT_REGION;
  const [generated] = useState(() => ({ id: crypto.randomUUID(), time: nowWithoutMilliseconds() }));
  return { ...generated, accountId, region };
}
