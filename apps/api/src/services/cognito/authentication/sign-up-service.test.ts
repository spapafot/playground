import {
  AddCustomAttributesCommand,
  CognitoIdentityProviderClient,
  DescribeUserPoolCommand,
  UpdateUserPoolCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addCustomAttributes,
  type CustomAttributeInput,
  MAX_CUSTOM_ATTRIBUTES,
  setAttributeVerification,
  setSelfRegistration,
  toCustomSchemaAttribute,
} from './sign-up-service.js';

const POOL_ID = 'us-east-1_abc123';
const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
});

function attribute(overrides: Partial<CustomAttributeInput> = {}): CustomAttributeInput {
  return {
    name: 'tenant',
    dataType: 'String',
    mutable: true,
    minimum: null,
    maximum: null,
    ...overrides,
  };
}

function mockPool(customAttributeCount = 0): void {
  cognitoMock.on(DescribeUserPoolCommand).resolves({
    UserPool: {
      Id: POOL_ID,
      Name: 'lc-cog-auth-pool',
      MfaConfiguration: 'OFF',
      AutoVerifiedAttributes: ['phone_number'],
      UserAttributeUpdateSettings: {
        AttributesRequireVerificationBeforeUpdate: ['phone_number'],
      },
      AdminCreateUserConfig: {
        AllowAdminCreateUserOnly: false,
        InviteMessageTemplate: { EmailSubject: 'Welcome' },
      },
      SchemaAttributes: [
        { Name: 'sub', AttributeDataType: 'String' },
        ...Array.from({ length: customAttributeCount }, (_, index) => ({
          Name: `custom:attribute${index}`,
          AttributeDataType: 'String' as const,
        })),
      ],
    },
  });
  cognitoMock.on(UpdateUserPoolCommand).resolves({});
  cognitoMock.on(AddCustomAttributesCommand).resolves({});
}

beforeEach(() => {
  cognitoMock.reset();
});

describe('setAttributeVerification', () => {
  it('should save the verified attributes and the attributes kept until verified', async () => {
    mockPool();

    await setAttributeVerification(client, POOL_ID, {
      attributesToVerify: ['email'],
      attributesRequireVerificationBeforeUpdate: ['email'],
    });

    expect(cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input).toMatchObject({
      AutoVerifiedAttributes: ['email'],
      UserAttributeUpdateSettings: { AttributesRequireVerificationBeforeUpdate: ['email'] },
    });
  });

  it.each([
    ['attributes to verify', { attributesToVerify: ['email'] }],
    [
      'attributes that keep their value',
      { attributesToVerify: ['phone_number'], attributesRequireVerificationBeforeUpdate: [] },
    ],
  ])('should refuse a form that was opened with other %s', async (_case, loaded) => {
    mockPool();

    const save = setAttributeVerification(client, POOL_ID, { attributesToVerify: [] }, loaded);

    await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(cognitoMock.commandCalls(UpdateUserPoolCommand)).toHaveLength(0);
  });

  it('should keep the list that the request leaves out', async () => {
    mockPool();

    await setAttributeVerification(client, POOL_ID, {
      attributesRequireVerificationBeforeUpdate: [],
    });

    expect(cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input).toMatchObject({
      AutoVerifiedAttributes: ['phone_number'],
      UserAttributeUpdateSettings: { AttributesRequireVerificationBeforeUpdate: [] },
    });
  });
});

describe('toCustomSchemaAttribute', () => {
  it('should put String limits in the string constraints', () => {
    expect(toCustomSchemaAttribute(attribute({ minimum: '1', maximum: '64' }))).toEqual({
      Name: 'tenant',
      AttributeDataType: 'String',
      Mutable: true,
      StringAttributeConstraints: { MinLength: '1', MaxLength: '64' },
    });
  });

  it('should put Number limits in the number constraints', () => {
    const schemaAttribute = toCustomSchemaAttribute(
      attribute({ name: 'level', dataType: 'Number', mutable: false, minimum: '0', maximum: '10' }),
    );

    expect(schemaAttribute).toEqual({
      Name: 'level',
      AttributeDataType: 'Number',
      Mutable: false,
      NumberAttributeConstraints: { MinValue: '0', MaxValue: '10' },
    });
  });

  it('should send no constraints without limits', () => {
    expect(toCustomSchemaAttribute(attribute({ dataType: 'DateTime' }))).toEqual({
      Name: 'tenant',
      AttributeDataType: 'DateTime',
      Mutable: true,
    });
  });
});

describe('addCustomAttributes', () => {
  it('should add the attributes in one request', async () => {
    mockPool(2);

    await addCustomAttributes(client, POOL_ID, [attribute(), attribute({ name: 'plan' })]);

    const input = cognitoMock.commandCalls(AddCustomAttributesCommand)[0]?.args[0].input;
    expect(input?.CustomAttributes?.map((schemaAttribute) => schemaAttribute.Name)).toEqual([
      'tenant',
      'plan',
    ]);
  });

  it('should refuse attributes beyond the limit of the pool', async () => {
    mockPool(MAX_CUSTOM_ATTRIBUTES - 1);

    const add = addCustomAttributes(client, POOL_ID, [attribute(), attribute({ name: 'plan' })]);

    await expect(add).rejects.toMatchObject({
      name: 'LimitExceededException',
      $metadata: { httpStatusCode: 400 },
    });
    expect(cognitoMock.commandCalls(AddCustomAttributesCommand)).toHaveLength(0);
  });
});

describe('setSelfRegistration', () => {
  it('should switch self-registration and keep the invitation message', async () => {
    mockPool();

    await setSelfRegistration(client, POOL_ID, false);

    expect(
      cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input.AdminCreateUserConfig,
    ).toEqual({
      AllowAdminCreateUserOnly: true,
      InviteMessageTemplate: { EmailSubject: 'Welcome' },
    });
  });
});
