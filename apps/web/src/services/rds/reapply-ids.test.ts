import { describe, expect, it } from 'vitest';

import { reapplyIds } from './reapply-ids';

describe('reapplyIds', () => {
  it('should add and remove what the user did, and keep what was changed elsewhere', () => {
    const list = reapplyIds(['a', 'b', 'c'], ['a', 'c', 'mine'], ['a', 'b', 'elsewhere']);

    // c was removed elsewhere, and the user left it alone
    expect(list).toEqual(['a', 'elsewhere', 'mine']);
  });

  it('should answer the new list when the user changed nothing', () => {
    expect(reapplyIds(['a'], ['a'], ['b'])).toEqual(['b']);
  });
});
