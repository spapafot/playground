import { describe, expect, it } from 'vitest';

import { changeStatement } from '../iam/policy-visual/policy-visual-model';
import {
  addStatement,
  changePrincipals,
  findPolicyGaps,
  isIncomplete,
  readStatementDraft,
  removeStatement,
  type StatementDraft,
  statementLabel,
  writeStatementDraft,
} from './policy-statement';

const ROLE_ARN = 'arn:aws:iam::000000000000:role/app';
const STATEMENT = {
  Sid: 'Read',
  Effect: 'Allow',
  Principal: { AWS: ROLE_ARN },
  Action: 'secretsmanager:GetSecretValue',
  Resource: '*',
  Condition: { Bool: { 'aws:SecureTransport': true } },
};

function policyWith(...statements: unknown[]): string {
  return JSON.stringify({ Version: '2012-10-17', Id: 'mine', Statement: statements });
}

function draftOf(statement: unknown): StatementDraft {
  const draft = readStatementDraft(statement);
  if (typeof draft === 'string') throw new Error(`Not a draft: ${draft}`);
  return draft;
}

function changed(statement: object, change: (draft: StatementDraft) => StatementDraft): unknown {
  const text = writeStatementDraft(policyWith(statement), 0, change(draftOf(statement)));
  return (JSON.parse(text) as { Statement: unknown[] }).Statement[0];
}

function deny(draft: StatementDraft): StatementDraft {
  return { ...draft, statement: changeStatement(draft.statement, { effect: 'Deny' }) };
}

describe('policy statements', () => {
  it('should add statements with a free Sid and keep the rest of the policy', () => {
    // Act
    const text = addStatement(policyWith({ ...STATEMENT, Sid: 'Statement2' }));

    // Assert
    expect(JSON.parse(text)).toEqual({
      Version: '2012-10-17',
      Id: 'mine',
      Statement: [
        { ...STATEMENT, Sid: 'Statement2' },
        { Sid: 'Statement3', Effect: 'Allow', Principal: {}, Action: [], Resource: '*' },
      ],
    });
  });

  it.each(['', '{}', '{"Statement": []}'])('should give the empty policy %j a version', (text) => {
    expect(JSON.parse(addStatement(text))).toMatchObject({
      Version: '2012-10-17',
      Statement: [{ Sid: 'Statement1' }],
    });
  });

  it('should give no version to a policy that has none', () => {
    // Arrange: a single statement may also stand without a list
    const text = JSON.stringify({ Statement: STATEMENT });

    // Act
    const edited = writeStatementDraft(text, 0, deny(draftOf(STATEMENT)));

    // Assert
    expect(JSON.parse(edited)).toEqual({ Statement: { ...STATEMENT, Effect: 'Deny' } });
    expect(JSON.parse(addStatement(text))).not.toHaveProperty('Version');
    expect(JSON.parse(removeStatement(text, 0))).toEqual({ Statement: [] });
  });

  it('should remove only the chosen statement', () => {
    // Act
    const text = removeStatement(policyWith(STATEMENT, { ...STATEMENT, Sid: 'Other' }), 0);

    // Assert
    expect(JSON.parse(text)).toMatchObject({ Id: 'mine', Statement: [{ Sid: 'Other' }] });
  });

  it('should name a statement by its Sid or its place', () => {
    expect(statementLabel(STATEMENT, 0)).toBe('Read');
    expect(statementLabel({ Effect: 'Allow' }, 1)).toBe('Statement 2');
  });

  it.each([
    [{ AWS: ROLE_ARN }, { AWS: ROLE_ARN, Service: 'lambda.amazonaws.com' }],
    [{ AWS: [ROLE_ARN] }, { AWS: [ROLE_ARN], Service: 'lambda.amazonaws.com' }],
    [
      { Service: ['a.amazonaws.com'], AWS: [ROLE_ARN, '*'] },
      { Service: ['a.amazonaws.com', 'lambda.amazonaws.com'], AWS: [ROLE_ARN, '*'] },
    ],
    [
      { AWS: [], Federated: 'x' },
      { AWS: [], Federated: 'x', Service: 'lambda.amazonaws.com' },
    ],
  ])('should add a principal to %j and keep the others', (stored, expected) => {
    // Act
    const statement = changed({ ...STATEMENT, Principal: stored }, (draft) =>
      changePrincipals(draft, [
        ...draft.principals,
        { type: 'Service', value: ' lambda.amazonaws.com ' },
      ]),
    );

    // Assert
    expect(JSON.stringify(statement)).toBe(JSON.stringify({ ...STATEMENT, Principal: expected }));
  });

  it.each(['*', { AWS: '*' }, { AWS: ['*'] }])(
    'should keep %j when something else changes',
    (principal) => {
      const stored = { ...STATEMENT, Principal: principal };
      expect(changed(stored, deny)).toEqual({ ...stored, Effect: 'Deny' });
    },
  );

  it('should leave the text alone while a principal is not complete', () => {
    // Arrange
    const text = policyWith(STATEMENT);

    // Act
    const added = changePrincipals(draftOf(STATEMENT), [
      { type: 'AWS', value: ROLE_ARN },
      { type: 'AWS', value: '' },
    ]);
    const cleared = changePrincipals(draftOf(STATEMENT), [{ type: 'AWS', value: ' ' }]);

    // Assert
    expect([added, cleared].map(isIncomplete)).toEqual([true, true]);
    expect(writeStatementDraft(text, 0, added)).toBe(text);
    expect(writeStatementDraft(text, 0, cleared)).toBe(text);
  });

  it('should take a principal out again when its row is removed', () => {
    // Arrange: a statement pasted from IAM has no principal
    const action = 'secretsmanager:GetSecretValue';
    const statement = { Sid: 'Read', Effect: 'Allow', Action: action, Resource: '*' };
    const original = policyWith(statement);
    const added = changePrincipals(draftOf(statement), [{ type: 'AWS', value: ROLE_ARN }]);
    const withPrincipal = writeStatementDraft(original, 0, added);

    // Act
    const text = writeStatementDraft(withPrincipal, 0, changePrincipals(added, []));

    // Assert
    expect(JSON.parse(withPrincipal)).toEqual(
      JSON.parse(policyWith({ ...statement, Principal: { AWS: ROLE_ARN } })),
    );
    expect(JSON.parse(text)).toEqual(JSON.parse(original));
  });

  it('should name what the statements still need', () => {
    // Arrange
    const withoutPrincipals = changed(STATEMENT, (draft) => changePrincipals(draft, []));
    const text = policyWith(
      withoutPrincipals,
      { ...STATEMENT, Sid: 'NoArn', Resource: [] },
      { ...STATEMENT, Sid: undefined, Action: [] },
      { ...STATEMENT, Sid: 'JsonOnly', Action: undefined, NotAction: 'secretsmanager:*' },
      STATEMENT,
    );

    // Act and assert
    expect(findPolicyGaps(text)).toEqual([
      'Read: add a principal.',
      'NoArn: add an ARN, or choose All.',
      'Statement 3: choose at least one action.',
    ]);
  });

  it.each([
    [{ Principal: undefined, NotPrincipal: { AWS: ROLE_ARN } }, 'it uses NotPrincipal'],
    [{ Principal: { CanonicalUser: 'a' } }, 'it has a type of principal'],
    [{ Action: 'secretsmanager:Get*' }, 'it uses action wildcards'],
    [{ Condition: { StringEquals: { 'aws:PrincipalTag/name': 'Doe, J' } } }, 'has a comma'],
  ])('should leave a statement with %j to the JSON editor', (parts, reason) => {
    expect(readStatementDraft(JSON.parse(JSON.stringify({ ...STATEMENT, ...parts })))).toContain(
      reason,
    );
  });
});
