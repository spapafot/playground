import { describe, expect, it } from 'vitest';

import { findActionErrors, hasActionErrors, toAction, toActionDraft } from './action-draft';

describe('toAction', () => {
  it('should give back the action as it is stored when nothing was changed', () => {
    const stored = { Block: { CustomResponse: { ResponseCode: 403, Future: true } } };

    expect(toAction(toActionDraft(stored, 'Block'), stored)).toBe(stored);
  });

  it('should keep a member that the fields do not show when another one is changed', () => {
    const stored = { Block: { CustomResponse: { ResponseCode: 403, Future: true } } };
    const draft = { ...toActionDraft(stored, 'Block'), responseCode: '429' };

    expect(toAction(draft, stored)).toEqual({
      Block: { CustomResponse: { ResponseCode: 429, Future: true } },
    });
  });

  it('should take the chosen action instead of one that the fields do not know', () => {
    const stored = { FutureAction: { Level: 1 } };

    expect(toAction(toActionDraft({ Count: {} }, 'Block'), stored)).toEqual({ Count: {} });
  });

  it('should add headers to a request that is counted', () => {
    const draft = {
      ...toActionDraft({ Count: {} }, 'Block'),
      isCustomized: true,
      headers: [{ name: 'counted', value: 'yes' }],
    };

    expect(toAction(draft)).toEqual({
      Count: { CustomRequestHandling: { InsertHeaders: [{ Name: 'counted', Value: 'yes' }] } },
    });
  });
});

describe('findActionErrors', () => {
  it.each(['99', '600', '4x', ''])('should refuse the response code "%s"', (responseCode) => {
    const draft = { ...toActionDraft(undefined, 'Block'), isCustomized: true, responseCode };

    expect(findActionErrors(draft).responseCode).toBeDefined();
  });

  it('should ask for a header when the request should get some', () => {
    const draft = { ...toActionDraft(undefined, 'Allow'), isCustomized: true };

    expect(hasActionErrors(findActionErrors(draft))).toBe(true);
  });

  it('should not check an own response that is switched off', () => {
    const draft = { ...toActionDraft(undefined, 'Block'), responseCode: '' };

    expect(hasActionErrors(findActionErrors(draft))).toBe(false);
  });
});
