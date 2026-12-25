import {
  AddCustomAttributesCommand,
  type CognitoIdentityProviderClient,
  DescribeUserPoolCommand,
  type SchemaAttributeType,
} from '@aws-sdk/client-cognito-identity-provider';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { given } from '../given.js';
import { updateUserPool } from '../user-pool-update.js';
import { CognitoSettingsRequestError } from './authentication-errors.js';

export const VERIFIABLE_ATTRIBUTES = ['email', 'phone_number'] as const;
export type VerifiableAttribute = (typeof VERIFIABLE_ATTRIBUTES)[number];

/** A list that is left out stays as it is. */
export interface AttributeVerificationSettings {
  /** Empty when Cognito does not send verification messages. */
  attributesToVerify?: VerifiableAttribute[];
  /** "Keep original attribute value active when an update is pending" for these attributes. */
  attributesRequireVerificationBeforeUpdate?: VerifiableAttribute[];
}

const VERIFICATION_LISTS = [
  'attributesToVerify',
  'attributesRequireVerificationBeforeUpdate',
] as const satisfies readonly (keyof AttributeVerificationSettings)[];

/** The lists that the form was opened with. */
type LoadedVerification = Partial<Record<(typeof VERIFICATION_LISTS)[number], string[]>>;

export const CUSTOM_ATTRIBUTE_TYPES = ['String', 'Number', 'DateTime', 'Boolean'] as const;
export type CustomAttributeType = (typeof CUSTOM_ATTRIBUTE_TYPES)[number];

export interface CustomAttributeInput {
  /** Without the "custom:" prefix, which Cognito adds. */
  name: string;
  dataType: CustomAttributeType;
  mutable: boolean;
  /** Length for String, value for Number; ignored for the other types. */
  minimum: string | null;
  maximum: string | null;
}

/** The console's limit for a pool; AddCustomAttributes itself takes at most 25 per request. */
export const MAX_CUSTOM_ATTRIBUTES = 50;
export const MAX_CUSTOM_ATTRIBUTES_PER_REQUEST = 25;
const CUSTOM_ATTRIBUTE_PREFIX = 'custom:';

/**
 * The attributes to verify are one choice, and an attribute keeps its original value only while
 * Cognito verifies it. So `loaded`, the lists that the form was opened with, must both be current.
 */
export async function setAttributeVerification(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  settings: AttributeVerificationSettings,
  loaded: LoadedVerification = {},
): Promise<void> {
  await updateUserPool(client, userPoolId, (pool) => {
    const current: LoadedVerification = {
      attributesToVerify: pool.AutoVerifiedAttributes,
      attributesRequireVerificationBeforeUpdate:
        pool.UserAttributeUpdateSettings?.AttributesRequireVerificationBeforeUpdate,
    };
    for (const list of VERIFICATION_LISTS) {
      const storedList = (current[list] ?? []).toSorted();
      assertLoadedState('The attribute verification', loaded[list]?.toSorted(), storedList);
    }
    const keptAttributes = settings.attributesRequireVerificationBeforeUpdate;
    return given({
      AutoVerifiedAttributes: settings.attributesToVerify,
      UserAttributeUpdateSettings: keptAttributes && {
        AttributesRequireVerificationBeforeUpdate: keptAttributes,
      },
    });
  });
}

export function toCustomSchemaAttribute(attribute: CustomAttributeInput): SchemaAttributeType {
  const minimum = attribute.minimum ?? undefined;
  const maximum = attribute.maximum ?? undefined;
  const hasConstraints = minimum !== undefined || maximum !== undefined;
  return {
    Name: attribute.name,
    AttributeDataType: attribute.dataType,
    Mutable: attribute.mutable,
    ...(attribute.dataType === 'String' && hasConstraints
      ? { StringAttributeConstraints: { MinLength: minimum, MaxLength: maximum } }
      : {}),
    ...(attribute.dataType === 'Number' && hasConstraints
      ? { NumberAttributeConstraints: { MinValue: minimum, MaxValue: maximum } }
      : {}),
  };
}

export async function addCustomAttributes(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  attributes: CustomAttributeInput[],
): Promise<void> {
  const { UserPool } = await client.send(new DescribeUserPoolCommand({ UserPoolId: userPoolId }));
  const existingCount = (UserPool?.SchemaAttributes ?? []).filter((attribute) =>
    attribute.Name?.startsWith(CUSTOM_ATTRIBUTE_PREFIX),
  ).length;
  if (existingCount + attributes.length > MAX_CUSTOM_ATTRIBUTES) {
    throw new CognitoSettingsRequestError(
      'LimitExceededException',
      `A user pool can have at most ${MAX_CUSTOM_ATTRIBUTES} custom attributes. This user pool has ${existingCount}.`,
    );
  }
  await client.send(
    new AddCustomAttributesCommand({
      UserPoolId: userPoolId,
      CustomAttributes: attributes.map(toCustomSchemaAttribute),
    }),
  );
}

export async function setSelfRegistration(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  enabled: boolean,
): Promise<void> {
  await updateUserPool(client, userPoolId, {
    AdminCreateUserConfig: { AllowAdminCreateUserOnly: !enabled },
  });
}
