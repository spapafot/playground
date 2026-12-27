import { describe, expect, it } from 'vitest';
import { toLambdaTriggers, toUserPoolDetail } from './user-pool-mappers.js';

describe('toUserPoolDetail', () => {
  it('should build the well-known URLs on the emulator host', () => {
    const detail = toUserPoolDetail(
      { Id: 'us-east-1_abc', Name: 'pool' },
      'https://127.0.0.1:9297/',
    );

    expect(detail.openIdConfigurationUrl).toBe(
      'https://127.0.0.1:9297/us-east-1_abc/.well-known/openid-configuration',
    );
    expect(detail.tokenSigningKeyUrl).toBe(
      'https://127.0.0.1:9297/us-east-1_abc/.well-known/jwks.json',
    );
  });

  it('should fall back to the defaults the emulator applies', () => {
    const detail = toUserPoolDetail({ Id: 'us-east-1_abc' }, 'https://127.0.0.1:9297');

    expect(detail).toMatchObject({
      tier: 'ESSENTIALS',
      deletionProtection: 'INACTIVE',
      mfaConfiguration: 'OFF',
      allowedFirstAuthFactors: ['PASSWORD'],
      deviceConfiguration: null,
      threatProtection: { standardAuthMode: 'OFF', customAuthMode: 'OFF' },
      smsConfiguration: null,
      issuerType: 'ORIGINAL',
      keyConfiguration: { keyType: 'AWS_OWNED_KEY', kmsKeyArn: null },
      passwordPolicy: { minimumLength: 8, temporaryPasswordValidityDays: 7 },
    });
  });

  it('should map custom attributes with their constraints', () => {
    const detail = toUserPoolDetail(
      {
        Id: 'us-east-1_abc',
        SchemaAttributes: [
          {
            Name: 'custom:level',
            AttributeDataType: 'Number',
            Mutable: false,
            NumberAttributeConstraints: { MinValue: '0', MaxValue: '10' },
          },
          // Only Cognito writes the links of a federated user
          { Name: 'identities', AttributeDataType: 'String', Mutable: true },
        ],
      },
      'https://127.0.0.1:9297',
    );

    expect(detail.schemaAttributes).toEqual([
      {
        name: 'custom:level',
        dataType: 'Number',
        required: false,
        mutable: false,
        developerOnly: false,
        minimum: '0',
        maximum: '10',
      },
    ]);
  });

  it('should sort the recovery mechanisms by priority', () => {
    const detail = toUserPoolDetail(
      {
        Id: 'us-east-1_abc',
        AccountRecoverySetting: {
          RecoveryMechanisms: [
            { Name: 'verified_phone_number', Priority: 2 },
            { Name: 'verified_email', Priority: 1 },
          ],
        },
      },
      'https://127.0.0.1:9297',
    );

    expect(detail.accountRecovery.map((mechanism) => mechanism.name)).toEqual([
      'verified_email',
      'verified_phone_number',
    ]);
  });

  it('should key the custom ACR names by level number and leave out the default names', () => {
    // Since release 1.0.1111 the emulator reports all four levels, the defaults included
    const detail = toUserPoolDetail(
      {
        Id: 'us-east-1_abc',
        AcrConfiguration: {
          Level1: { AcrValue: 'urn:example:loa:1' },
          Level2: { AcrValue: 'urn:cognito:loa:2' },
          Level3: { AcrValue: 'urn:cognito:loa:3' },
          '4': { AcrValue: 'urn:example:loa:4' },
        },
      },
      'https://127.0.0.1:9297',
    );

    expect(detail.acrConfiguration).toEqual({ '1': 'urn:example:loa:1', '4': 'urn:example:loa:4' });
  });
});

describe('toLambdaTriggers', () => {
  it('should list plain and versioned triggers and skip the KMS key', () => {
    const triggers = toLambdaTriggers({
      PreSignUp: 'arn:aws:lambda:us-east-1:000000000000:function:pre',
      PreTokenGeneration: 'arn:aws:lambda:us-east-1:000000000000:function:token',
      PreTokenGenerationConfig: {
        LambdaVersion: 'V2_0',
        LambdaArn: 'arn:aws:lambda:us-east-1:000000000000:function:token',
      },
      KMSKeyID: 'arn:aws:kms:us-east-1:000000000000:key/1',
    });

    expect(triggers).toEqual([
      {
        trigger: 'PreSignUp',
        lambdaArn: 'arn:aws:lambda:us-east-1:000000000000:function:pre',
        lambdaVersion: null,
      },
      {
        trigger: 'PreTokenGenerationConfig',
        lambdaArn: 'arn:aws:lambda:us-east-1:000000000000:function:token',
        lambdaVersion: 'V2_0',
      },
    ]);
  });

  it('should return no triggers for a pool without LambdaConfig', () => {
    expect(toLambdaTriggers(undefined)).toEqual([]);
  });
});
