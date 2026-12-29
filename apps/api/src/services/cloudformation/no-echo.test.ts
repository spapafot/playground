import { describe, expect, it } from 'vitest';
import {
  findSecretResources,
  isSecretPath,
  joinSecretAttributes,
  maskedParameterKeys,
  maskResource,
  secretAttributesOf,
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
  const found = secretAttributesOf(findSecretResources(template, keys), logicalId);
  return found === 'all' ? found : [...found];
}

/** One resource, whose property "Password" is secret, and what else the test needs. */
function withResources(resources: string, conditions = ''): string {
  return `${conditions}Resources:
  First:
    Type: Custom::Vault
    Properties:
      Password: !Ref Password
${resources}`;
}

function withValue(value: string, type = 'Custom::Vault', secretProperty = 'Password'): string {
  return `Resources:
  First:
    Type: ${type}
    Properties:
      ${secretProperty}: !Ref Password
  Second:
    Type: AWS::SSM::Parameter
    Properties:
      Name: second
      Value: ${value}
`;
}

describe('findSecretResources', () => {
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

  describe('a function above the properties', () => {
    it.each([
      [
        'Fn::If',
        '      Fn::If:\n        - IsLarge\n        - {Value: !Ref Password}\n        - {}\n',
      ],
      ['Fn::Transform', '      Name: a\n      Fn::Transform: {Parameters: {Key: !Ref Password}}\n'],
    ])('should make all of them secret for %s', (_, properties) => {
      const template = `Resources:\n  Around:\n    Type: AWS::SSM::Parameter\n    Properties:\n${properties}`;

      expect(find(template, 'Around')).toEqual(['/Properties']);
    });

    it('should make all of them secret in JSON', () => {
      const branch = { Value: { Ref: 'Password' } };
      const template = JSON.stringify({
        Resources: { Around: { Properties: { 'Fn::If': ['IsLarge', branch, {}] } } },
      });

      expect(find(template, 'Around')).toEqual(['/Properties']);
    });
  });

  describe('a value that travels through a resource', () => {
    it.each([
      ['!GetAtt First.Password'],
      ["!GetAtt 'First.Outputs.Password'"],
      ['!GetAtt [First, Password]'],
      ['\n        Fn::GetAtt: First.Password'],
      ['\n        Fn::GetAtt: # the secret\n          - First\n          - Password'],
      ['!Sub "x-${First.Password}-y"'],
      ['!Sub |\n        x-${ First }'],
      ["!Join ['', [a, !GetAtt First.Password]]"],
      ['!If [IsLarge, !Ref First, small]'],
      ['\n        Ref: First'],
      ['{"Fn::GetAtt": ["First", "Password"]}'],
      ['!GetAtt [!FindInMap [Names, a, b], Password]'],
      ['{"Fn::GetAtt": [{"Fn::FindInMap": ["Names", "a", "b"]}, "Password"]}'],
      ['!GetAtt First.Arn'],
    ])('should be found in %s', (value) => {
      expect(find(withValue(value), 'Second')).toEqual(['/Properties/Value']);
    });

    it.each([['!GetAtt FirstOne.Password'], ['!Sub "${!First.Password}"'], ['First.Password']])(
      'should not be seen in %s',
      (value) => {
        expect(find(withValue(value), 'Second')).toEqual([]);
      },
    );

    it('should be followed over several resources, in any order', () => {
      const template = withResources(`  Fourth:
    Properties: {Value: !GetAtt Third.Value}
  Third:
    Properties:
      Value: !GetAtt Second.Value
  Second:
    Properties:
      Value: !GetAtt First.Password
`);

      expect(find(template, 'Second')).toEqual(['/Properties/Value']);
      expect(find(template, 'Third')).toEqual(['/Properties/Value']);
      expect(find(template, 'Fourth')).toEqual(['/Properties']);
    });

    it('should be followed through conditions, whose result tells about it', () => {
      const template = withResources(
        `  Second:
    Properties:
      Value: !If [IsLong, a, b]
      Name: !If [IsOther, a, b]
`,
        `Conditions:
  IsKnown: !Equals [!Ref Password, known]
  IsLong: !Not [!Condition IsKnown]
  IsOther: !Equals [!Ref Stage, known]
`,
      );

      expect(find(template, 'Second')).toEqual(['/Properties/Value']);
    });
  });

  describe('the ID and the ARN of a resource', () => {
    it.each([
      ['!GetAtt First.Arn'],
      ['!GetAtt [First, Arn]'],
      ['!Ref First'],
      ["!Sub '${First.Arn}:*'"],
      ['\n        Fn::GetAtt:\n          - First\n          - Arn'],
      ['{"Fn::GetAtt": ["First", "Arn"]}'],
    ])('should stay readable in %s when the value cannot be part of them', (value) => {
      const template = withValue(value, 'AWS::Lambda::Function', 'Environment');

      expect(find(template, 'First')).toEqual(['/Properties/Environment']);
      expect(find(template, 'Second')).toEqual([]);
    });

    it('should be secret when the name of the resource is', () => {
      const template = withValue('!GetAtt First.Arn', 'AWS::Lambda::Function', 'FunctionName');

      expect(find(template, 'Second')).toEqual(['/Properties/Value']);
    });

    it('should not keep another attribute readable', () => {
      const template = withValue('!GetAtt First.Value', 'AWS::SSM::Parameter', 'Value');

      expect(find(template, 'Second')).toEqual(['/Properties/Value']);
    });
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
