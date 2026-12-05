import { describe, expect, it } from 'vitest';

import { buildKeyPolicy, indentPolicy, policyJsonError } from './key-policy';

const ADMIN_ARN = 'arn:aws:iam::000000000000:role/admin';
const USER_ARN = 'arn:aws:iam::000000000000:user/app';
const SECOND_USER_ARN = 'arn:aws:iam::000000000000:role/worker';

interface PolicyStatement {
  Sid: string;
  Principal: { AWS: string | string[] };
  Action: string | string[];
  Condition?: unknown;
}

function statementsOf(policy: string): PolicyStatement[] {
  return (JSON.parse(policy) as { Statement: PolicyStatement[] }).Statement;
}

describe('buildKeyPolicy', () => {
  it("should write the console's captured policy when nothing is selected", () => {
    // Act
    const policy = buildKeyPolicy({
      administratorArns: [],
      userArns: [],
      allowAdministratorsToDelete: true,
    });

    // Assert
    expect(policy).toBe(
      [
        '{',
        '  "Id": "key-consolepolicy-3",',
        '  "Version": "2012-10-17",',
        '  "Statement": [',
        '    {',
        '      "Sid": "Enable IAM User Permissions",',
        '      "Effect": "Allow",',
        '      "Principal": {',
        '        "AWS": "arn:aws:iam::000000000000:root"',
        '      },',
        '      "Action": "kms:*",',
        '      "Resource": "*"',
        '    }',
        '  ]',
        '}',
      ].join('\n'),
    );
  });

  it('should add the administrator statement with the deletion actions when allowed', () => {
    // Act
    const statements = statementsOf(
      buildKeyPolicy({
        administratorArns: [ADMIN_ARN],
        userArns: [],
        allowAdministratorsToDelete: true,
      }),
    );

    // Assert
    expect(statements.map((statement) => statement.Sid)).toEqual([
      'Enable IAM User Permissions',
      'Allow administration of the key',
    ]);
    expect(statements[1]?.Principal).toEqual({ AWS: ADMIN_ARN });
    expect(statements[1]?.Action).toContain('kms:ScheduleKeyDeletion');
    expect(statements[1]?.Action).toContain('kms:CancelKeyDeletion');
  });

  it('should leave out the deletion actions when administrators may not delete the key', () => {
    // Act
    const statements = statementsOf(
      buildKeyPolicy({
        administratorArns: [ADMIN_ARN],
        userArns: [],
        allowAdministratorsToDelete: false,
      }),
    );

    // Assert
    expect(statements[1]?.Action).not.toContain('kms:ScheduleKeyDeletion');
    expect(statements[1]?.Action).not.toContain('kms:CancelKeyDeletion');
    expect(statements[1]?.Action).toContain('kms:RotateKeyOnDemand');
  });

  it('should add the use and grant statements with every user as a list', () => {
    // Act
    const statements = statementsOf(
      buildKeyPolicy({
        administratorArns: [],
        userArns: [USER_ARN, SECOND_USER_ARN],
        allowAdministratorsToDelete: true,
      }),
    );

    // Assert
    expect(statements.map((statement) => statement.Sid)).toEqual([
      'Enable IAM User Permissions',
      'Allow use of the key',
      'Allow attachment of persistent resources',
    ]);
    expect(statements[1]?.Principal).toEqual({ AWS: [USER_ARN, SECOND_USER_ARN] });
    expect(statements[2]?.Condition).toEqual({ Bool: { 'kms:GrantIsForAWSResource': true } });
  });
});

describe('indentPolicy', () => {
  it('should re-indent the emulator format with two spaces and no space before colons', () => {
    // Act
    const text = indentPolicy('{\n    "Version" : "2012-10-17"\n}');

    // Assert
    expect(text).toBe('{\n  "Version": "2012-10-17"\n}');
  });

  it('should keep text that is not JSON as it is', () => {
    // Act
    const text = indentPolicy('not json');

    // Assert
    expect(text).toBe('not json');
  });
});

describe('policyJsonError', () => {
  it.each([
    ['{"Version": ', 'The policy is not valid JSON.'],
    ['[]', 'The policy must be a JSON object.'],
    ['{}', null],
  ])('should answer %j with %j', (text, message) => {
    // Act
    const error = policyJsonError(text);

    // Assert
    expect(error).toBe(message);
  });
});
