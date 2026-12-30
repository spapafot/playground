import { describe, expect, it } from 'vitest';
import type { PolicyStatement } from '../../shared/resource-policy.js';
import { DISTRIBUTION_ARN } from '../test-distribution.js';
import { checkBucketPolicy } from './bucket-policy-check.js';

const ANY_DISTRIBUTION = 'arn:aws:cloudfront::000000000000:distribution/*';
const OBJECTS = 'arn:aws:s3:::shop/*';
const allow: PolicyStatement = {
  Effect: 'Allow',
  Principal: { Service: 'cloudfront.amazonaws.com' },
  Action: 's3:GetObject',
  Resource: OBJECTS,
  Condition: { StringEquals: { 'AWS:SourceArn': DISTRIBUTION_ARN } },
};
const deny: PolicyStatement = { Effect: 'Deny', Principal: '*', Action: 's3:*', Resource: OBJECTS };

function accessOf(statements: PolicyStatement[], originPath = '') {
  return checkBucketPolicy(JSON.stringify({ Statement: statements }), {
    distributionArn: DISTRIBUTION_ARN,
    bucketName: 'shop',
    originPath,
  }).access;
}

// The answers of the emulator to a request for an object: 200 for the first list, 403 for the others
describe('check of a bucket policy', () => {
  it.each<[string, PolicyStatement[]]>([
    ['the statement of the console', [allow]],
    ['no condition', [{ ...allow, Condition: undefined }]],
    [
      'a list of ARNs',
      [{ ...allow, Condition: { StringEquals: { 'aws:SourceArn': ['x', DISTRIBUTION_ARN] } } }],
    ],
    [
      'an ARN with a wildcard',
      [{ ...allow, Condition: { ArnLike: { 'AWS:SourceArn': ANY_DISTRIBUTION } } }],
    ],
    [
      'the account',
      [{ ...allow, Condition: { StringEquals: { 'aws:sourceaccount': '000000000000' } } }],
    ],
    [
      'an operator for a missing key',
      [{ ...allow, Condition: { StringLikeIfExists: { 'AWS:SourceArn': '*' } } }],
    ],
    [
      'several services',
      [{ ...allow, Principal: { Service: ['s3.amazonaws.com', 'cloudfront.amazonaws.com'] } }],
    ],
    ['everybody with the ARN', [{ ...allow, Principal: '*' }]],
    ['an action with a wildcard', [{ ...allow, Action: ['s3:Put*', 's3:get*'] }]],
    ['every action but one', [{ ...allow, Action: undefined, NotAction: 's3:PutObject' }]],
    ['a resource with a wildcard for the bucket', [{ ...allow, Resource: 'arn:aws:s3:::sh*' }]],
    ['a denied upload', [allow, { ...deny, Action: 's3:PutObject' }]],
    [
      'a denied connection without TLS',
      [allow, { ...deny, Condition: { Bool: { 'aws:SecureTransport': 'false' } } }],
    ],
    [
      'another distribution that is denied',
      [
        allow,
        {
          ...allow,
          Effect: 'Deny',
          Condition: { StringEquals: { 'AWS:SourceArn': `${DISTRIBUTION_ARN}X` } },
        },
      ],
    ],
  ])('should find access with %s', (_case, statements) => {
    expect(accessOf(statements)).toBe('granted');
  });

  it.each<[string, PolicyStatement[]]>([
    ['no statement', []],
    ['another principal', [{ ...allow, Principal: { AWS: 'arn:aws:iam::000000000000:root' } }]],
    [
      'only the list of the bucket',
      [{ ...allow, Action: 's3:ListBucket', Resource: 'arn:aws:s3:::shop' }],
    ],
    ['the bucket without its objects', [{ ...allow, Resource: 'arn:aws:s3:::shop' }]],
    ['another bucket', [{ ...allow, Resource: 'arn:aws:s3:::shop-old/*' }]],
    [
      'another account',
      [{ ...allow, Condition: { StringEquals: { 'AWS:SourceAccount': '111111111111' } } }],
    ],
    [
      'one condition of two',
      [
        {
          ...allow,
          Condition: {
            StringEquals: {
              'AWS:SourceArn': DISTRIBUTION_ARN,
              'AWS:SourceAccount': '111111111111',
            },
          },
        },
      ],
    ],
    [
      'a wildcard that the operator takes as a letter',
      [{ ...allow, Condition: { StringEquals: { 'AWS:SourceArn': ANY_DISTRIBUTION } } }],
    ],
  ])('should find no access with %s', (_case, statements) => {
    expect(accessOf(statements)).toBe('missing');
  });

  it('should find the statement that denies access', () => {
    expect(accessOf([allow, deny])).toBe('denied');
    expect(accessOf([allow, { ...allow, Effect: 'Deny' }])).toBe('denied');
  });

  it.each<[string, PolicyStatement[]]>([
    ['a part of the objects', [{ ...allow, Resource: 'arn:aws:s3:::shop/other/*' }]],
    ['a denied part of the objects', [allow, { ...deny, Resource: 'arn:aws:s3:::shop/*.key' }]],
    [
      'a condition that it does not know',
      [{ ...allow, Condition: { DateLessThan: { 'aws:CurrentTime': '2030-01-01' } } }],
    ],
    [
      'everybody but one',
      [
        allow,
        { ...deny, Principal: undefined, NotPrincipal: { Service: 'cloudfront.amazonaws.com' } },
      ],
    ],
    [
      'a policy variable in a condition',
      [
        allow,
        {
          ...deny,
          Condition: { StringEquals: { 'aws:SourceAccount': '${aws:SourceAccount}' } },
        },
      ],
    ],
  ])('should not judge %s', (_case, statements) => {
    expect(accessOf(statements)).toBe('unclear');
  });

  it('should look only at the objects under the path of the origin', () => {
    const images = [{ ...allow, Resource: 'arn:aws:s3:::shop/images/*' }];
    expect(accessOf(images, '/images')).toBe('granted');
    expect(accessOf(images, '/videos')).toBe('missing');
  });

  it('should not judge a policy variable that can stand for the path of the origin', () => {
    const team = { ...deny, Resource: 'arn:aws:s3:::shop/${aws:PrincipalTag/team}/*' };
    expect(accessOf([allow, team], '/images')).toBe('unclear');
  });
});
