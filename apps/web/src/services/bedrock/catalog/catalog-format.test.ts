import { describe, expect, it } from 'vitest';

import {
  formatCustomizations,
  formatInferenceTypes,
  formatLatency,
  formatLifecycleStatus,
  formatModalities,
  formatProfileRegions,
  formatStreaming,
} from './catalog-format';

describe('catalog formatters', () => {
  it('should list modalities in the console order', () => {
    // Act
    const text = formatModalities(['EMBEDDING', 'IMAGE', 'TEXT']);

    // Assert
    expect(text).toBe('Text, Image, Embedding');
  });

  it('should show "-" for missing values', () => {
    // Assert
    expect(formatModalities([])).toBe('-');
    expect(formatCustomizations([])).toBe('-');
    expect(formatLifecycleStatus(null)).toBe('-');
    expect(formatStreaming(null)).toBe('-');
    expect(formatLatency(null)).toBe('-');
  });

  it('should name inference types, customizations and lifecycle states', () => {
    // Assert
    expect(formatInferenceTypes(['ON_DEMAND', 'PROVISIONED'])).toBe('On-demand, Provisioned');
    expect(formatCustomizations(['FINE_TUNING', 'DISTILLATION'])).toBe('Fine-tuning, Distillation');
    expect(formatLifecycleStatus('LEGACY')).toBe('Legacy');
    expect(formatStreaming(false)).toBe('Not supported');
  });

  it('should read the Regions of a profile from its model ARNs, once each', () => {
    // Act
    const regions = formatProfileRegions([
      'arn:aws:bedrock:us-east-1::foundation-model/a',
      'arn:aws:bedrock:us-west-2::foundation-model/a',
      'arn:aws:bedrock:us-east-1::foundation-model/b',
    ]);

    // Assert
    expect(regions).toBe('us-east-1, us-west-2');
  });
});
