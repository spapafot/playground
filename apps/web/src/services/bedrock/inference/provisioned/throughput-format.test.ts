import { describe, expect, it } from 'vitest';

import { createThroughput } from '../inference-test-data';
import { commitmentTermLabel, countByState, throughputStatus } from './throughput-format';

describe('countByState', () => {
  it('should count one that is being created as inactive', () => {
    // Arrange
    const throughputs = ['InService', 'InService', 'Failed', 'Updating', 'Creating'].map((status) =>
      createThroughput({ status }),
    );

    // Act
    const counts = countByState(throughputs);

    // Assert
    expect(counts).toEqual([
      { label: 'Active', count: 2 },
      { label: 'Failed', count: 1 },
      { label: 'Updating', count: 1 },
      { label: 'Inactive', count: 1 },
    ]);
  });
});

describe('commitmentTermLabel', () => {
  it('should name a term, the lack of one and a term that Playground does not know', () => {
    expect(commitmentTermLabel('SixMonths')).toBe('6 months');
    expect(commitmentTermLabel(null)).toBe('No commitment');
    expect(commitmentTermLabel('OneYear')).toBe('OneYear');
  });
});

describe('throughputStatus', () => {
  it('should show the words of the console', () => {
    expect(throughputStatus('InService')).toEqual({ type: 'success', label: 'In service' });
  });
});
