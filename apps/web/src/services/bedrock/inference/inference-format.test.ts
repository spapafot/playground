import { describe, expect, it } from 'vitest';

import {
  buildModelNames,
  formatRecordCounts,
  formatRegionName,
  isJobRunning,
  isJobStoppable,
  jobStatus,
} from './inference-format';
import {
  HAIKU_ID,
  HAIKU_PROFILE,
  MODEL_OPTIONS,
  modelArn,
  NOVA_PRO_ID,
  NOVA_PRO_PROFILE,
} from './inference-test-data';

describe('buildModelNames', () => {
  const names = buildModelNames(MODEL_OPTIONS);

  it('should name a catalog model by id or ARN', () => {
    expect(names.modelName(NOVA_PRO_ID)).toBe('Nova Pro');
    expect(names.modelName(modelArn(NOVA_PRO_ID))).toBe('Nova Pro');
    expect(names.providerOf(modelArn(NOVA_PRO_ID))).toBe('Amazon');
  });

  it('should name a model the catalog lacks after the profile that routes to it', () => {
    expect(names.modelName(HAIKU_ID)).toBe('Anthropic Claude 3 Haiku');
    expect(names.profileModelName(HAIKU_PROFILE.arn)).toBe('Anthropic Claude 3 Haiku');
    expect(names.profileModelName(NOVA_PRO_PROFILE.arn)).toBe('Nova Pro');
    expect(names.profileName(HAIKU_PROFILE.arn)).toBe('US Anthropic Claude 3 Haiku');
    expect(names.providerOf(HAIKU_ID)).toBe('Anthropic');
  });

  it('should fall back to ids before the options have loaded', () => {
    const empty = buildModelNames(undefined);
    expect(empty.modelName(HAIKU_ID)).toBe(HAIKU_ID);
    expect(empty.profileModelName(HAIKU_PROFILE.arn)).toBe(HAIKU_PROFILE.id);
    expect(empty.providerOf(HAIKU_ID)).toBeNull();
  });
});

describe('formatRegionName', () => {
  it('should prefix known Regions with their name', () => {
    expect(formatRegionName('us-west-2')).toBe('US West (Oregon) us-west-2');
    expect(formatRegionName('eu-central-1')).toBe('eu-central-1');
  });
});

describe('job statuses', () => {
  it.each([
    ['Submitted', true, true],
    ['InProgress', true, true],
    ['Stopping', false, true],
    ['Completed', false, false],
    ['Failed', false, false],
  ])('%s: stoppable %s, running %s', (status, stoppable, running) => {
    expect(isJobStoppable(status)).toBe(stoppable);
    expect(isJobRunning(status)).toBe(running);
  });

  it('should label the statuses as the console does', () => {
    expect(jobStatus('InProgress')).toEqual({ type: 'in-progress', label: 'In progress' });
    expect(jobStatus('PartiallyCompleted')).toEqual({
      type: 'warning',
      label: 'Partially completed',
    });
    expect(jobStatus(null)).toBeNull();
  });

  it('should summarise the record counts', () => {
    expect(formatRecordCounts({ total: 3, processed: 3, success: 2, error: 1 })).toBe(
      '3 of 3 processed, 2 succeeded, 1 failed',
    );
    expect(formatRecordCounts(null)).toBe('-');
  });
});
