import type { Rule } from '@aws-sdk/client-wafv2';
import { describe, expect, it } from 'vitest';
import type { RuleJson } from '../rule-json.js';
import {
  addRule,
  addRules,
  deleteResponseBody,
  deleteRule,
  putResponseBody,
  reorderRules,
  replaceRule,
  type RuleHolder,
} from './rule-changes.js';

const CHANGED = expect.objectContaining({ name: 'ChangedSinceOpened' });

function rule(name: string, priority?: number): RuleJson {
  return {
    Name: name,
    ...(priority !== undefined && { Priority: priority }),
    Statement: { GeoMatchStatement: { CountryCodes: ['US'] } },
    Action: { Block: {} },
  };
}

function holderOf(...rules: RuleJson[]): RuleHolder {
  return { Rules: rules as unknown as Rule[] };
}

const places = ({ Rules: rules = [] }: RuleHolder) =>
  rules.map(({ Name: name, Priority: priority }) => [name, priority]);

describe('addRule', () => {
  it('should put a rule after all others', () => {
    expect(places(addRule(holderOf(rule('a', 7), rule('b', 3)), rule('new')))).toEqual([
      ['a', 7],
      ['b', 3],
      ['new', 8],
    ]);
  });

  it('should keep the priority that the JSON of the rule has', () => {
    expect(places(addRule(holderOf(rule('a', 7)), rule('new', 2)))).toEqual([
      ['a', 7],
      ['new', 2],
    ]);
  });

  it('should refuse a name that another rule has', () => {
    expect(() => addRule(holderOf(rule('a', 0)), rule('a'))).toThrow(
      'A rule with the name a already exists.',
    );
  });

  it('should refuse a statement type that WAF does not have', () => {
    const misspelled = { ...rule('a'), Statement: { GeoMatchStatment: {} } };

    expect(() => addRule(holderOf(), misspelled)).toThrow('"GeoMatchStatment" is not a statement');
  });

  it('should number the rules of a new web ACL in their order', () => {
    expect(addRules([rule('a'), rule('b')]).map(({ Priority: priority }) => priority)).toEqual([
      0, 1,
    ]);
  });
});

describe('replaceRule', () => {
  it('should leave a rule in the place where somebody else moved it', () => {
    const holder = holderOf(rule('a', 4), rule('b', 1));
    const edited = { ...rule('a', 0), Action: { Count: {} } };

    const changed = replaceRule(holder, { rule: edited, loaded: rule('a', 0) });

    expect(changed.Rules).toEqual([{ ...rule('a', 4), Action: { Count: {} } }, rule('b', 1)]);
  });

  it('should move the rule when its priority changed in the JSON', () => {
    const changed = replaceRule(holderOf(rule('a', 0), rule('b', 1)), {
      rule: rule('a', 5),
      loaded: rule('a', 0),
    });

    expect(places(changed)).toEqual([
      ['a', 5],
      ['b', 1],
    ]);
  });

  it('should keep a statement type that it does not know, and refuse a new one', () => {
    const stored = { ...rule('a', 0), Statement: { FutureStatement: { Level: 1 } } };
    const holder = holderOf(stored);

    const edited = { ...stored, Action: { Count: {} } };
    expect(replaceRule(holder, { rule: edited, loaded: stored }).Rules).toEqual([edited]);
    const unknown = { ...stored, Statement: { NotStatement: { Statement: { Other: {} } } } };
    expect(() => replaceRule(holder, { rule: unknown, loaded: stored })).toThrow('"Other"');
  });

  it('should refuse a new name that another rule has', () => {
    const holder = holderOf(rule('a', 0), rule('b', 1));

    expect(() => replaceRule(holder, { rule: rule('b', 0), loaded: rule('a', 0) })).toThrow(
      'already exists',
    );
  });
});

describe('deleteRule', () => {
  it('should leave the other rules', () => {
    expect(places(deleteRule(holderOf(rule('a', 0), rule('b', 1)), 'a'))).toEqual([['b', 1]]);
  });

  it('should say when somebody else deleted it before', () => {
    expect(() => deleteRule(holderOf(), 'a')).toThrow(CHANGED);
  });
});

describe('reorderRules', () => {
  const holder = holderOf(rule('a', 0), rule('b', 10), rule('c', 20));

  it('should share out the priorities in the new order', () => {
    const changed = reorderRules(holder, { names: ['c', 'a', 'b'], loaded: ['a', 'b', 'c'] });

    expect(places(changed)).toEqual([
      ['a', 10],
      ['b', 20],
      ['c', 0],
    ]);
  });

  it.each([
    ['somebody else moved the rules', ['b', 'a', 'c'], ['a', 'c', 'b']],
    ['somebody else added a rule', ['b', 'a'], ['a', 'b']],
    ['the new order leaves out a rule', ['b', 'a'], ['a', 'b', 'c']],
  ])('should refuse when %s', (_when, names, loaded) => {
    expect(() => reorderRules(holder, { names, loaded })).toThrow(CHANGED);
  });
});

describe('response bodies', () => {
  const body = { ContentType: 'TEXT_PLAIN' as const, Content: 'old' };
  const other = { ContentType: 'TEXT_HTML' as const, Content: '<p>' };
  const holder = { CustomResponseBodies: { mine: body, other } };

  it('should replace one body and keep the others', () => {
    const newBody = { ...body, Content: 'new' };

    expect(putResponseBody(holder, 'mine', { body: newBody, loaded: body })).toEqual({
      CustomResponseBodies: { mine: newBody, other },
    });
  });

  it('should refuse to replace one that somebody else changed', () => {
    const loaded = { ...body, Content: 'older' };

    expect(() => putResponseBody(holder, 'mine', { body, loaded })).toThrow(CHANGED);
  });

  it('should refuse a new one with a taken name', () => {
    expect(() => putResponseBody(holder, 'other', { body, loaded: null })).toThrow(
      'A response body with the name other already exists.',
    );
  });

  it('should delete one body and keep the others', () => {
    expect(deleteResponseBody(holder, 'mine')).toEqual({ CustomResponseBodies: { other } });
    expect(() => deleteResponseBody(holder, 'none')).toThrow(CHANGED);
  });
});
