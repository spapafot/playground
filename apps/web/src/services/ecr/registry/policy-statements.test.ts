import { describe, expect, it } from 'vitest';

import { policyStatementsOf } from './policy-statements';

describe('policyStatementsOf', () => {
  it('should read single texts and lists alike', () => {
    // Arrange
    const policy = JSON.stringify({
      Statement: {
        Sid: 'AllowPull',
        Effect: 'Allow',
        Principal: { AWS: ['111122223333', '444455556666'], Service: 'ecs.amazonaws.com' },
        Action: 'ecr:BatchImportUpstreamImage',
        Resource: ['arn:one', 'arn:two'],
      },
    });

    // Act and assert
    expect(policyStatementsOf(policy)).toEqual([
      {
        sid: 'AllowPull',
        effect: 'Allow',
        principals: ['AWS: 111122223333', 'AWS: 444455556666', 'Service: ecs.amazonaws.com'],
        actions: ['ecr:BatchImportUpstreamImage'],
        resources: ['arn:one', 'arn:two'],
      },
    ]);
  });

  it('should show a statement for everyone', () => {
    const [statement] = policyStatementsOf('{"Statement":[{"Effect":"Deny","Principal":"*"}]}');
    expect(statement).toMatchObject({ sid: null, principals: ['*'], actions: [], resources: [] });
  });

  it.each(['no json', '[]', '{}'])('should find no statements in %s', (text) => {
    expect(policyStatementsOf(text)).toEqual([]);
  });
});
