import { describe, expect, it } from 'vitest';

import {
  canSync,
  defaultDataSourceName,
  defaultKnowledgeBaseName,
  formatDataSourceType,
  knowledgeBaseNameConstraint,
  sentenceCase,
  syncStatus,
  validateResourceName,
} from './knowledge-bases-format';

describe('knowledge-bases-format', () => {
  describe('validateResourceName', () => {
    it.each(['lc-kb', 'lc_kb_1', 'A1-b2_c3'])('should accept %s', (name) => {
      expect(validateResourceName(name)).toBeNull();
    });

    it.each([
      ['', 'Enter a name.'],
      ['a'.repeat(101), 'The name can have up to 100 characters.'],
    ])('should refuse %j with %s', (name, message) => {
      expect(validateResourceName(name)).toBe(message);
    });

    it.each(['-lc', 'lc--kb', 'lc kb', 'lc.kb'])('should refuse the pattern of %s', (name) => {
      expect(validateResourceName(name)).toMatch(/^Use letters, numbers, _ and -\./);
    });
  });

  it('should count the characters of the KB name as the console does', () => {
    expect(knowledgeBaseNameConstraint('hr-docs')).toBe(
      'Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen). Character count: 7/100.',
    );
  });

  it('should build the console default names', () => {
    expect(defaultKnowledgeBaseName()).toMatch(/^knowledge-base-quick-start-[a-z0-9]{5}$/);
    expect(defaultDataSourceName('hr')).toBe('hr-data-source');
    expect(defaultDataSourceName('hr', ['hr-data-source', 'hr-data-source-2'])).toBe(
      'hr-data-source-3',
    );
  });

  it('should call a managed connector that reads a bucket Amazon S3', () => {
    expect(
      formatDataSourceType({ type: 'MANAGED_KNOWLEDGE_BASE_CONNECTOR', s3Uri: 's3://a/' }),
    ).toBe('Amazon S3');
    expect(formatDataSourceType({ type: 'CUSTOM', s3Uri: null })).toBe('Custom');
    expect(formatDataSourceType({ type: null, s3Uri: null })).toBe('-');
  });

  it('should label sync statuses and fall back to sentence case', () => {
    expect(syncStatus('IN_PROGRESS')).toEqual({ label: 'In progress', type: 'in-progress' });
    expect(syncStatus('SOMETHING_NEW')).toEqual({ label: 'Something new', type: 'info' });
    expect(sentenceCase('DELETE_UNSUCCESSFUL')).toBe('Delete unsuccessful');
  });

  it('should allow a sync only for an available data source without a running sync', () => {
    expect(canSync({ type: 'S3', status: 'AVAILABLE' }, null)).toBe(true);
    expect(canSync({ type: 'S3', status: 'AVAILABLE' }, { status: 'COMPLETE' })).toBe(true);
    expect(canSync({ type: 'S3', status: 'AVAILABLE' }, { status: 'STARTING' })).toBe(false);
    expect(canSync({ type: 'S3', status: 'FAILED' }, null)).toBe(false);
    expect(canSync({ type: 'CUSTOM', status: 'AVAILABLE' }, null)).toBe(false);
  });
});
