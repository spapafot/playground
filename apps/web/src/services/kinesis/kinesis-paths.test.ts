import { matchPath } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { kinesisPaths, readStreamTab } from './kinesis-paths';

describe('kinesisPaths', () => {
  it('should lead back to a consumer, whose ID has a colon', () => {
    const path = kinesisPaths.sharingPolicy('clicks', 'reports:1764577800');

    const { consumerId = '' } = matchPath(kinesisPaths.consumerPolicyPattern, path)?.params ?? {};
    expect(decodeURIComponent(consumerId)).toBe('reports:1764577800');
  });

  it('should keep a stream called "create" apart from the create page', () => {
    const path = kinesisPaths.stream('create');

    expect(path).not.toBe(kinesisPaths.createDataStream);
    expect(matchPath(kinesisPaths.streamPattern, path)?.params.streamName).toBe('create');
  });

  it('should open the first tab for an unknown one', () => {
    expect(readStreamTab('sharing')).toBe('sharing');
    expect(readStreamTab('nothing')).toBe('consumers');
    expect(readStreamTab(undefined)).toBe('consumers');
  });
});
