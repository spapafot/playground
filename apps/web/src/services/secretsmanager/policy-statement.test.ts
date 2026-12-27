import { describe, expect, it } from 'vitest';

import {
  addStatement,
  changeStatement,
  readStatementDraft,
  removeStatement,
  type StatementDraft,
  statementLabel,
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

function changed(statement: object, changes: (draft: StatementDraft) => StatementDraft): unknown {
  const before = draftOf(statement);
  const text = changeStatement(policyWith(statement), 0, before, changes(before));
  return (JSON.parse(text) as { Statement: unknown[] }).Statement[0];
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

  it('should start a policy from an empty text', () => {
    expect(JSON.parse(addStatement(''))).toMatchObject({
      Version: '2012-10-17',
      Statement: [{ Sid: 'Statement1' }],
    });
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

  it('should change only the part that the user edited', () => {
    // Act
    const statement = changed(STATEMENT, (draft) => ({
      ...draft,
      principals: [...draft.principals, { type: 'Service', value: ' lambda.amazonaws.com ' }],
    }));

    // Assert: the single action and the condition keep the way they were written
    expect(statement).toEqual({
      ...STATEMENT,
      Principal: { AWS: ROLE_ARN, Service: 'lambda.amazonaws.com' },
    });
  });

  it('should leave the text alone while a new row is not filled in', () => {
    // Arrange
    const text = policyWith(STATEMENT);
    const before = draftOf(STATEMENT);
    const statement = {
      ...before.statement,
      conditions: [
        ...before.statement.conditions,
        { operator: 'StringEquals', key: 'aws:PrincipalOrgID', values: ' ' },
      ],
    };

    // Act
    const after = changeStatement(text, 0, before, {
      principals: [...before.principals, { type: 'AWS', value: '' }],
      statement,
    });

    // Assert
    expect(after).toBe(text);
  });

  it('should remove the condition with its last row', () => {
    // Act
    const statement = changed(STATEMENT, (draft) => ({
      ...draft,
      statement: { ...draft.statement, conditions: [] },
    }));

    // Assert
    expect(statement).not.toHaveProperty('Condition');
  });

  it('should read "*" as everyone and keep how it is written', () => {
    // Arrange
    const everyone = { ...STATEMENT, Effect: 'Deny', Principal: '*' };

    // Act
    const statement = changed(everyone, (draft) => ({
      ...draft,
      statement: { ...draft.statement, allActions: true, actions: [] },
    }));

    // Assert
    expect(draftOf(everyone).principals).toEqual([{ type: 'AWS', value: '*' }]);
    expect(statement).toEqual({ ...everyone, Action: 'secretsmanager:*' });
  });

  it.each([
    [{ Principal: undefined, NotPrincipal: { AWS: ROLE_ARN } }, 'it uses NotPrincipal'],
    [{ Principal: { CanonicalUser: 'a' } }, 'it has a type of principal'],
    [{ Action: 'secretsmanager:Get*' }, 'it uses action wildcards'],
    [{ Condition: { StringEquals: { 'aws:PrincipalTag/name': 'Doe, J' } } }, 'has commas'],
  ])('should leave a statement with %j to the JSON editor', (parts, reason) => {
    expect(readStatementDraft(JSON.parse(JSON.stringify({ ...STATEMENT, ...parts })))).toContain(
      reason,
    );
  });
});
