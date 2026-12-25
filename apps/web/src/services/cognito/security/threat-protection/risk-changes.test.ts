import { describe, expect, it } from 'vitest';

import { createRiskSettings } from '../security-test-data';
import { moveRiskChanges } from './risk-changes';

const BLOCK = { action: 'BLOCK', notify: false } as const;
const ALLOW = { action: 'NO_ACTION', notify: false } as const;

describe('moveRiskChanges', () => {
  it('should put only the changes of the user on top of the new settings', () => {
    const opened = createRiskSettings({ lowRisk: ALLOW, mediumRisk: ALLOW });
    const edited = { ...opened, lowRisk: BLOCK };
    const current = { ...opened, lowRisk: null, mediumRisk: BLOCK, highRisk: BLOCK };

    expect(moveRiskChanges(opened, edited, current)).toEqual({ ...current, lowRisk: BLOCK });
  });

  it('should merge the IP ranges of both sides', () => {
    const opened = createRiskSettings({ blockedIpRanges: ['10.0.0.0/8', '192.0.2.0/24'] });
    const edited = { ...opened, blockedIpRanges: ['192.0.2.0/24', '203.0.113.0/24'] };
    const current = { ...opened, blockedIpRanges: ['10.0.0.0/8', '198.51.100.0/24'] };

    expect(moveRiskChanges(opened, edited, current).blockedIpRanges).toEqual([
      '198.51.100.0/24',
      '203.0.113.0/24',
    ]);
  });
});
