import { describe, expect, it } from 'vitest';

import { isTransitionalStatus } from './rds-queries';

describe('isTransitionalStatus', () => {
  it.each(['creating', 'modifying', 'backing-up', 'deleting', 'STARTING', 'IN_PROGRESS'])(
    'should treat %s as changing, so the lists keep polling',
    (status) => {
      expect(isTransitionalStatus(status)).toBe(true);
    },
  );

  it.each(['available', 'active', 'stopped', 'retained', 'incompatible-network', 'COMPLETE'])(
    'should treat %s as settled, so the lists stop polling',
    (status) => {
      expect(isTransitionalStatus(status)).toBe(false);
    },
  );
});
