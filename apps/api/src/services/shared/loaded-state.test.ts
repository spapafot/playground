import { describe, expect, it } from 'vitest';
import { applyListEdit, assertLoadedPolicy, assertLoadedState } from './loaded-state.js';

const CHANGED = {
  name: 'ChangedSinceOpened',
  message:
    'The policy of q-1 changed since you opened this page. Nothing was saved. Open the page again to see the current state.',
  $metadata: { httpStatusCode: 409 },
};

describe('assertLoadedState', () => {
  it('should refuse a save from an older state', () => {
    expect(() => assertLoadedState('The policy of q-1', { a: [1, 2] }, { a: [2, 1] })).toThrow(
      expect.objectContaining(CHANGED),
    );
  });

  it('should take a state that came back from a page', () => {
    // A request has no undefined fields, and its keys can be in another order
    expect(() =>
      assertLoadedState('The policy', { b: null, a: 1 }, { a: 1, b: null, c: undefined }),
    ).not.toThrow();
  });

  it('should compare nothing for a client that sends no state', () => {
    expect(() => assertLoadedState('The policy', undefined, { a: 1 })).not.toThrow();
  });
});

describe('assertLoadedPolicy', () => {
  it('should ignore the layout of the text', () => {
    expect(() =>
      assertLoadedPolicy('The policy', '{ "a": 1,\n "b": 2 }', '{"b":2,"a":1}'),
    ).not.toThrow();
  });

  it.each([
    ['another content', '{"a":1}', '{"a":2}'],
    ['a policy that was deleted', '{"a":1}', null],
    ['a policy that was added', null, '{"a":1}'],
  ])('should refuse %s', (_case, loaded, current) => {
    expect(() => assertLoadedPolicy('The policy of q-1', loaded, current)).toThrow(
      expect.objectContaining(CHANGED),
    );
  });

  it('should compare a text that is not JSON as it is', () => {
    expect(() => assertLoadedPolicy('The policy', 'a', 'a')).not.toThrow();
    expect(() => assertLoadedPolicy('The policy', 'a', 'b')).toThrow();
  });
});

describe('applyListEdit', () => {
  it('should keep what was added elsewhere and not bring back what was removed', () => {
    // Arrange
    const loaded = ['sg-1', 'sg-2', 'sg-3'];
    const current = ['sg-1', 'sg-2', 'sg-4'];
    const desired = ['sg-1', 'sg-3', 'sg-5'];

    // Act
    const result = applyListEdit(current, loaded, desired);

    // Assert
    expect(result).toEqual(['sg-1', 'sg-4', 'sg-5']);
  });

  it('should answer the desired list when nothing changed elsewhere', () => {
    expect(applyListEdit(['sg-1'], ['sg-1'], ['sg-2'])).toEqual(['sg-2']);
  });
});
