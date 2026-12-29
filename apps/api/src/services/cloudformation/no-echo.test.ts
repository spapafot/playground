import { describe, expect, it } from 'vitest';
import {
  findSecretAttributes,
  isSecretPath,
  joinSecretAttributes,
  maskedParameterKeys,
  maskResource,
} from './no-echo.js';

const KEYS = ['Password'];

const YAML_TEMPLATE = `# The queue of the shop
Description: |
  Resources: not a key
AWSTemplateFormatVersion: '2010-09-09'
Parameters:
  Password: {Type: String, NoEcho: true}
  PasswordHint: {Type: String}
Resources:
  # Holds !Ref Password
  Database:
    Type: AWS::RDS::DBInstance
    Properties:
      MasterUserPassword: !Ref Password
      MasterUsername: !Ref PasswordHint
      Tags:
      - Key: url
        Value: !Sub 'https://\${Password}@example.com'

      Port: 5432
    Metadata:
      note:
        Ref: Password
  "Quoted":
    Type: AWS::SSM::Parameter
    Properties: {Type: String, Value: !Ref 'Password'}
  Inline: {Type: AWS::SNS::Topic, Properties: {DisplayName: !Ref Password}}
  Queue:
    Type: AWS::SQS::Queue
    Properties:
      QueueName: !Ref PasswordHint
Outputs:
  Hint: {Value: !Ref Password}
`;

const JSON_TEMPLATE = JSON.stringify({
  Resources: {
    Function: {
      Type: 'AWS::Lambda::Function',
      Properties: {
        FunctionName: 'orders',
        Environment: { Variables: { TOKEN: { Ref: 'Password' } } },
        Description: { 'Fn::Sub': 'Key ${ Password }' },
      },
    },
    Queue: { Type: 'AWS::SQS::Queue' },
  },
});

function find(template: string, logicalId: string, keys: readonly string[] = KEYS) {
  const found = findSecretAttributes(template, logicalId, keys);
  return found === 'all' ? found : [...found];
}

describe('findSecretAttributes', () => {
  it('should find the properties of a YAML resource that a NoEcho parameter feeds', () => {
    expect(find(YAML_TEMPLATE, 'Database')).toEqual([
      '/Properties/MasterUserPassword',
      '/Properties/Tags',
      '/Metadata',
    ]);
  });

  it('should take the properties as a whole when they are in flow style', () => {
    expect(find(YAML_TEMPLATE, 'Quoted')).toEqual(['/Properties']);
  });

  it('should take a resource as a whole when it is in flow style', () => {
    expect(find(YAML_TEMPLATE, 'Inline')).toBe('all');
  });

  it('should find nothing in a resource that uses only other parameters', () => {
    expect(find(YAML_TEMPLATE, 'Queue')).toEqual([]);
  });

  it('should find the properties of a JSON resource', () => {
    expect(find(JSON_TEMPLATE, 'Function')).toEqual([
      '/Properties/Environment',
      '/Properties/Description',
    ]);
    expect(find(JSON_TEMPLATE, 'Queue')).toEqual([]);
  });

  it('should find nothing for a resource that the template does not have', () => {
    expect(find(YAML_TEMPLATE, 'Other')).toEqual([]);
  });

  it('should find nothing without NoEcho parameters', () => {
    expect(find(YAML_TEMPLATE, 'Database', [])).toEqual([]);
  });

  it('should take every resource as secret when the template cannot be read', () => {
    const flow = '{Parameters: {Password: {NoEcho: true}}, Resources: {A: {B: !Ref Password}}}';

    expect(find(flow, 'A')).toBe('all');
  });
});

describe('isSecretPath', () => {
  const secrets = new Set(['/Properties/Environment']);

  it.each([
    ['/Properties/Environment', true],
    ['/Properties/Environment/Variables/TOKEN', true],
    ['/Properties/EnvironmentName', false],
    ['/Properties', false],
  ])('should answer for %s', (path, expected) => {
    expect(isSecretPath(path, secrets)).toBe(expected);
    expect(isSecretPath(path, 'all')).toBe(true);
  });
});

describe('maskResource', () => {
  const resource = JSON.stringify({
    Properties: { Name: 'a', Password: 'clear' },
    Metadata: { note: 'clear' },
  });

  it('should mask the secret attributes and keep the others', () => {
    const masked = maskResource(resource, new Set(['/Properties/Password', '/Metadata']));

    expect(JSON.parse(masked ?? '')).toEqual({
      Properties: { Name: 'a', Password: '****' },
      Metadata: '****',
    });
  });

  it('should mask every value of a secret resource', () => {
    expect(JSON.parse(maskResource(resource, 'all') ?? '')).toEqual({
      Properties: { Name: '****', Password: '****' },
      Metadata: '****',
    });
  });

  it('should mask a text that is no JSON', () => {
    expect(maskResource('clear', 'all')).toBe('****');
  });

  it('should leave a resource without secrets as it is', () => {
    expect(maskResource(resource, new Set())).toBe(resource);
    expect(maskResource(undefined, 'all')).toBeUndefined();
  });
});

describe('joinSecretAttributes', () => {
  it('should join the paths of both templates', () => {
    expect(joinSecretAttributes(new Set(['/A']), new Set(['/B']))).toEqual(new Set(['/A', '/B']));
    expect(joinSecretAttributes(new Set(['/A']), 'all')).toBe('all');
  });
});

describe('maskedParameterKeys', () => {
  it('should find the parameters whose values are hidden', () => {
    expect(
      maskedParameterKeys([
        { ParameterKey: 'Password', ParameterValue: '****' },
        { ParameterKey: 'Stage', ParameterValue: 'dev' },
      ]),
    ).toEqual(['Password']);
    expect(maskedParameterKeys(undefined)).toEqual([]);
  });
});
