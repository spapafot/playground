import { describe, expect, it } from 'vitest';

import { firstFreeName } from './first-free-name';

describe('firstFreeName', () => {
  it('should skip the numbers other resources use', () => {
    const name = firstFreeName('LoadBalancer-', ['LoadBalancer-1', 'LoadBalancer-2', 'other']);

    expect(name).toBe('LoadBalancer-3');
  });
});
