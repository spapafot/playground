import { describe, expect, it } from 'vitest';

import { buildKeyPolicy, indentPolicy, policyJsonError, readDefaultKeyPolicy } from './key-policy';
import { ROOT_ONLY_POLICY } from './kms-test-data';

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

describe('readDefaultKeyPolicy', () => {
  it('should read back the choices of a policy the wizard wrote, in any key order', () => {
    // Arrange
    const written = buildKeyPolicy({
      administratorArns: [ADMIN_ARN],
      userArns: [USER_ARN, SECOND_USER_ARN],
      allowAdministratorsToDelete: false,
    });
    const parsed = JSON.parse(written) as Record<string, unknown>;
    const reordered = JSON.stringify(Object.fromEntries(Object.entries(parsed).reverse()));

    // Act
    const choices = readDefaultKeyPolicy(written);

    // Assert
    expect(choices).toEqual({
      administratorArns: [ADMIN_ARN],
      userArns: [USER_ARN, SECOND_USER_ARN],
      allowAdministratorsToDelete: false,
      policyId: 'key-consolepolicy-3',
    });
    expect(readDefaultKeyPolicy(reordered)).not.toBeNull();
  });

  it("should read the emulator's root-only policy with its own Id", () => {
    // Act
    const choices = readDefaultKeyPolicy(ROOT_ONLY_POLICY);

    // Assert
    expect(choices).toEqual({
      administratorArns: [],
      userArns: [],
      allowAdministratorsToDelete: true,
      policyId: 'key-default-1',
    });
  });

  it.each([
    [
      'an extra action',
      (policy: { Statement: Array<{ Action: unknown }> }) => {
        policy.Statement[1] = { ...policy.Statement[1], Action: ['kms:*'] };
      },
    ],
    [
      'an extra statement',
      (policy: { Statement: unknown[] }) => {
        policy.Statement.push({ Sid: 'Other', Effect: 'Deny', Action: 'kms:*', Resource: '*' });
      },
    ],
  ])('should refuse a policy with %s', (_change, edit) => {
    // Arrange
    const policy = JSON.parse(
      buildKeyPolicy({
        administratorArns: [ADMIN_ARN],
        userArns: [],
        allowAdministratorsToDelete: true,
      }),
    ) as { Statement: Array<{ Action: unknown }> };
    edit(policy);

    // Act
    const choices = readDefaultKeyPolicy(JSON.stringify(policy));

    // Assert
    expect(choices).toBeNull();
  });

  it('should refuse text that is not JSON', () => {
    // Act
    const choices = readDefaultKeyPolicy('{');

    // Assert
    expect(choices).toBeNull();
  });
});

describe('buildKeyPolicy with a kept Id', () => {
  it('should write the given Id, or none', () => {
    // Arrange
    const choices = { administratorArns: [], userArns: [], allowAdministratorsToDelete: true };

    // Act
    const withId = JSON.parse(buildKeyPolicy(choices, 'key-default-1')) as { Id?: string };
    const withoutId = JSON.parse(buildKeyPolicy(choices, null)) as { Id?: string };

    // Assert
    expect(withId.Id).toBe('key-default-1');
    expect(withoutId.Id).toBeUndefined();
  });
});
