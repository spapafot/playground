import { describe, expect, it } from 'vitest';

import {
  changeStatement,
  type ConditionDraft,
  findConditionErrors,
  findFirstStatementGap,
  hasIncompleteRows,
  readStatement,
  readVisualPolicy,
  type StatementFields,
  type VisualStatement,
  writeVisualPolicy,
} from './policy-visual-model';

/** Without its layout, but with every digit and the order of the keys. */
function compact(text: string): string {
  return text.replace(/\s+(?=[\]}{["\dtfn-]|$)/g, '');
}

function firstStatement(document: string): VisualStatement {
  const statement = readVisualPolicy(document)?.statements[0];
  if (statement?.kind !== 'visual') throw new Error('The form cannot show this statement');
  return statement;
}

/** Edits the first statement of a document in the form, and writes the document. */
function editFirst(
  document: string,
  changesOf: (statement: VisualStatement) => Partial<StatementFields>,
): string {
  const policy = readVisualPolicy(document);
  if (!policy) throw new Error('Not a policy');
  const statement = firstStatement(document);
  const statements = [
    changeStatement(statement, changesOf(statement)),
    ...policy.statements.slice(1),
  ];
  return compact(writeVisualPolicy({ ...policy, statements }));
}

const STATEMENT = '"Effect":"Allow","Action":"sqs:SendMessage","Resource":"*"';
const IP_ROW: ConditionDraft = { operator: 'IpAddress', key: 'aws:SourceIp', values: '5.6.7.8' };

describe('policy-visual-model', () => {
  describe('readStatement', () => {
    it('should read the service, actions, resources and conditions of a statement', () => {
      // Act
      const statement = readStatement({
        Sid: 'SendOrders',
        Effect: 'Allow',
        Action: ['sqs:SendMessage', 'sqs:ReceiveMessage'],
        Resource: 'arn:aws:sqs:us-east-1:000000000000:orders',
        Condition: { IpAddress: { 'aws:SourceIp': ['10.0.0.0/8', '192.168.0.0/16'] } },
      });

      // Assert
      expect(statement).toMatchObject({
        kind: 'visual',
        effect: 'Allow',
        service: 'sqs',
        allActions: false,
        actions: ['SendMessage', 'ReceiveMessage'],
        allResources: false,
        resources: ['arn:aws:sqs:us-east-1:000000000000:orders'],
        conditions: [
          { operator: 'IpAddress', key: 'aws:SourceIp', values: '10.0.0.0/8, 192.168.0.0/16' },
        ],
      });
    });

    it.each([
      [{ Effect: 'Allow', NotAction: 'iam:*', Resource: '*' }, 'it uses NotAction'],
      [
        { Effect: 'Allow', Action: ['sqs:SendMessage', 's3:GetObject'] },
        'it names actions of several services',
      ],
      [{ Effect: 'Allow', Action: 's3:Get*', Resource: '*' }, 'it uses action wildcards'],
      [{ Effect: 'Allow', Action: '*', Resource: '*' }, 'it allows every action of every service'],
      [
        {
          Effect: 'Allow',
          Action: 'sqs:*',
          Resource: '*',
          Condition: { StringEquals: { 'aws:x': { a: 1 } } },
        },
        'its condition has nested values',
      ],
      [
        {
          Effect: 'Allow',
          Action: 'sqs:*',
          Resource: '*',
          Condition: { StringEquals: { 'aws:PrincipalTag/name': 'Doe, J' } },
        },
        'a value of its condition has a comma, or a space at its start or end',
      ],
      [
        {
          Effect: 'Allow',
          Action: 'sqs:*',
          Resource: '*',
          Condition: { StringEquals: { 'aws:x': ['', 'a'] } },
        },
        'one of several values of its condition is empty',
      ],
      [
        { Effect: 'Allow', Action: 'sqs:*', Resource: '*', Condition: { StringEquals: {} } },
        'its condition has an operator without keys',
      ],
      [
        { Effect: 'Allow', Action: 'SQS:SendMessage', Resource: '*' },
        'one of its actions is not written as service:Action',
      ],
    ])('should keep %j as JSON because %s', (statement, reason) => {
      // Act
      const read = readStatement(statement);

      // Assert
      expect(read).toEqual({ kind: 'raw', statement, reason });
    });
  });

  it('should write the statements back and keep the ones it cannot show', () => {
    // Arrange
    const kept = { Effect: 'Deny', NotAction: 'iam:*', Resource: '*' };
    const policy = readVisualPolicy(
      JSON.stringify({
        Version: '2012-10-17',
        Statement: [{ Effect: 'Allow', Action: 'sqs:*', Resource: '*' }, kept],
      }),
    );

    // Act
    const document = policy && writeVisualPolicy(policy);

    // Assert
    expect(JSON.parse(document ?? '')).toEqual({
      Version: '2012-10-17',
      Statement: [{ Effect: 'Allow', Action: 'sqs:*', Resource: '*' }, kept],
    });
  });

  describe('a change of one element', () => {
    it.each([
      [
        'a single action',
        '{"Statement":[{"Effect":"Allow","Action":"sqs:SendMessage","Resource":"*"}]}',
      ],
      [
        'a list with one action',
        '{"Statement":[{"Effect":"Allow","Action":["sqs:SendMessage"],"Resource":["*"]}]}',
      ],
      [
        'an action that is there twice',
        '{"Statement":[{"Effect":"Allow","Action":["sqs:SendMessage","sqs:SendMessage","sqs:*"],"Resource":"*"}]}',
      ],
      [
        '"*" next to an ARN',
        '{"Statement":[{"Effect":"Allow","Action":"sqs:*","Resource":["*","arn:aws:sqs:us-east-1:000000000000:a"]}]}',
      ],
      [
        'another order of the keys',
        '{"Id":"mine","Statement":[{"Resource":"*","Condition":{"Bool":{"aws:SecureTransport":"true"}},"Action":"sqs:*","Effect":"Allow","Sid":"A"}],"Version":"2012-10-17"}',
      ],
      [
        'a statement without a list',
        '{"Version":"2012-10-17","Statement":{"Effect":"Allow","Action":"sqs:*","Resource":"*"}}',
      ],
      [
        'numbers and booleans',
        '{"Statement":[{"Effect":"Allow","Action":"sqs:*","Resource":"*","Condition":{"NumericLessThan":{"aws:MultiFactorAuthAge":3600},"Bool":{"aws:SecureTransport":true},"NumericEquals":{"aws:x":[1.0,12345678901234567890,"1"]}}}]}',
      ],
      [
        'empty values',
        '{"Statement":[{"Effect":"Allow","Action":"sqs:*","Resource":"*","Condition":{"StringEquals":{"aws:a":"","aws:b":[],"aws:c":[""]}}}]}',
      ],
      [
        'an empty condition',
        '{"Statement":[{"Effect":"Allow","Action":"sqs:*","Resource":"*","Condition":{}}]}',
      ],
      [
        'statements that it cannot show',
        '{"Statement":[{"Effect":"Allow","Action":"sqs:*","Resource":"*"},{"Effect":"Deny","NotAction":"iam:*","Resource":"*","Extra":{"n":1.50}},{"Effect":"Allow","Action":"sqs:*","Resource":"*","Condition":{"StringEquals":{"aws:PrincipalTag/name":"Doe, J"}}}]}',
      ],
    ])('should keep %s', (_title, document) => {
      // Act
      const written = editFirst(document, () => ({ effect: 'Deny' }));

      // Assert
      expect(written).toBe(document.replace('"Effect":"Allow"', '"Effect":"Deny"'));
    });

    it('should keep the other conditions exactly when one is edited', () => {
      // Arrange
      const stored = `{"Statement":[{${STATEMENT},"Condition":{"NumericLessThan":{"aws:MultiFactorAuthAge":3600},"IpAddress":{"aws:SourceIp":"1.2.3.4"},"StringEquals":{"aws:a":[]},"Bool":{"aws:SecureTransport":true}}}]}`;

      // Act
      const written = editFirst(stored, ({ conditions }) => ({
        conditions: conditions.map((condition) =>
          condition.operator === 'IpAddress' ? { ...condition, values: '5.6.7.8' } : condition,
        ),
      }));

      // Assert
      expect(written).toBe(stored.replace('1.2.3.4', '5.6.7.8'));
    });

    it('should keep the type of the values that stay in an edited list', () => {
      // Arrange
      const stored = `{"Statement":[{${STATEMENT},"Condition":{"NumericEquals":{"aws:x":[1.0,2,"2"]}}}]}`;

      // Act
      const written = editFirst(stored, ({ conditions: [condition] }) => ({
        conditions: [{ ...condition!, values: '1.0, 2, 2, 3' }],
      }));

      // Assert
      expect(written).toBe(stored.replace('[1.0,2,"2"]', '[1.0,2,"2","3"]'));
    });

    it('should bring back the stored form when an edit is undone', () => {
      // Arrange
      const stored = `{"Statement":[{${STATEMENT}}]}`;
      const opened = firstStatement(stored);

      // Act
      const added = changeStatement(opened, { actions: ['SendMessage', 'ReceiveMessage'] });
      const undone = changeStatement(added, { actions: ['SendMessage'] });

      // Assert
      expect(added.json.Action).toEqual(['sqs:SendMessage', 'sqs:ReceiveMessage']);
      expect(undone.json).toEqual(opened.stored);
    });
  });

  describe('a row that is not complete', () => {
    const stored = `{"Statement":[{${STATEMENT},"Condition":{"IpAddress":{"aws:SourceIp":"1.2.3.4"}}}]}`;
    const [storedRow] = firstStatement(stored).conditions as [ConditionDraft];

    it.each([
      ['repeats an operator and key', [storedRow, IP_ROW], [{}, { duplicate: expect.any(String) }]],
      [
        'takes the key of another row',
        [storedRow, { ...IP_ROW, key: ' aws:SourceIp ' }],
        [{}, { duplicate: expect.any(String) }],
      ],
      ['lost its value', [{ ...storedRow, values: ' , ' }], [{ values: expect.any(String) }]],
      ['lost its key', [{ ...storedRow, key: '' }], [{ key: expect.any(String) }]],
      [
        'is new',
        [storedRow, { operator: 'StringEquals', key: '', values: '' }],
        [{}, { key: expect.any(String), values: expect.any(String) }],
      ],
    ])('should be an error and leave the condition alone when it %s', (_title, rows, errors) => {
      // Act
      const changed = changeStatement(firstStatement(stored), { conditions: rows });

      // Assert
      expect(findConditionErrors(rows)).toEqual(errors);
      expect(hasIncompleteRows(changed)).toBe(true);
      expect(changed.json).toEqual(changed.stored);
    });

    it('should be written once it is complete', () => {
      // Arrange
      const repeated = changeStatement(firstStatement(stored), { conditions: [storedRow, IP_ROW] });

      // Act
      const changed = changeStatement(repeated, {
        conditions: [storedRow, { ...IP_ROW, operator: 'NotIpAddress' }],
      });

      // Assert
      expect(hasIncompleteRows(changed)).toBe(false);
      expect(changed.json.Condition).toEqual({
        IpAddress: { 'aws:SourceIp': '1.2.3.4' },
        NotIpAddress: { 'aws:SourceIp': ['5.6.7.8'] },
      });
    });

    it('should keep the ARNs of the policy while one of them is empty', () => {
      // Arrange
      const arn = 'arn:aws:sqs:us-east-1:000000000000:a';
      const statement = readStatement({ Effect: 'Allow', Action: 'sqs:*', Resource: arn });

      // Act
      const changed = changeStatement(statement as VisualStatement, { resources: [''] });

      // Assert
      expect(hasIncompleteRows(changed)).toBe(true);
      expect(changed.json.Resource).toBe(arn);

      // Act: "All" hides the rows
      const all = changeStatement(changed, { allResources: true });

      // Assert
      expect(hasIncompleteRows(all)).toBe(false);
      expect(all.json.Resource).toBe('*');
    });

    it('should only remove a condition with its row', () => {
      // Act
      const changed = changeStatement(firstStatement(stored), { conditions: [] });

      // Assert
      expect(hasIncompleteRows(changed)).toBe(false);
      expect(changed.json).not.toHaveProperty('Condition');
    });
  });

  it.each([
    [{ actions: [] }, 'actions', 'Action'],
    [{ allResources: false, resources: [] }, 'resources', 'Resource'],
  ])('should keep an emptied list as a gap for %j', (changes, gap, element) => {
    // Act
    const changed = changeStatement(firstStatement(`{"Statement":[{${STATEMENT}}]}`), changes);

    // Assert
    expect(changed.json).toEqual({ ...changed.stored, [element]: [] });
    expect(findFirstStatementGap([changed])).toEqual({ index: 0, gap });
  });

  it('should answer null for a document that is not JSON', () => {
    // Act
    const policy = readVisualPolicy('{"Version": ');

    // Assert
    expect(policy).toBeNull();
  });
});
