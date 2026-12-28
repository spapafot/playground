import { z } from 'zod';
import { VERIFICATION_TYPES } from './message-templates-service.js';
import {
  DEVICE_TRACKING_MODES,
  FIRST_AUTH_FACTORS,
  MAX_SESSIONS_PER_USER,
  MFA_ENFORCEMENTS,
  RECOVERY_DELIVERY_METHODS,
} from './sign-in-service.js';
import {
  CUSTOM_ATTRIBUTE_TYPES,
  MAX_CUSTOM_ATTRIBUTES_PER_REQUEST,
  VERIFIABLE_ATTRIBUTES,
} from './sign-up-service.js';

// Limits and patterns the emulator enforces (probed), which are AWS's own
const EMAIL_ADDRESS_PATTERN = /^[\p{L}\p{M}\p{S}\p{N}\p{P}]+@[\p{L}\p{M}\p{S}\p{N}\p{P}]+$/u;
const MAX_SENDER_NAME_LENGTH = 256;
const CONFIGURATION_SET_PATTERN = /^[\w-]{1,64}$/;
const SES_IDENTITY_ARN_PATTERN = /^arn:aws[\w-]*:ses:[\w-]+:\d{12}:identity\/\S+$/;
const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;
const ROLE_ARN_PATTERN = /^arn:aws:iam::\d{12}:role\/[\w+=,.@/-]+$/;
const EXTERNAL_ID_PATTERN = /^[\w+=,.@:/-]{2,1224}$/;
// The limits of AWS End User Messaging SMS, which the emulator does not check
const ORIGINATION_IDENTITY_PATTERN = /^[\w:/+-]{1,256}$/;
const SMS_CONFIGURATION_SET_PATTERN = /^[\w:/-]{1,256}$/;
const INDIA_ID_PATTERN = /^[!-~]{1,50}$/;
const REGION_PATTERN = /^[a-z]{2}(-[a-z]+)+-\d$/;
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 99;
const MAX_TEMPORARY_PASSWORD_DAYS = 365;
const MAX_PASSWORD_HISTORY = 24;
const MAX_RELYING_PARTY_ID_LENGTH = 127;
const ACR_VALUE_PATTERN = /^[\x21\x23-\x5B\x5D-\x7E]+$/;
const MAX_ACR_VALUE_LENGTH = 64;
const MAX_CUSTOM_ATTRIBUTE_NAME_LENGTH = 20;
const CUSTOM_ATTRIBUTE_NAME_PATTERN = /^[\p{L}\p{M}\p{S}\p{N}\p{P}]+$/u;
const MAX_STRING_ATTRIBUTE_LENGTH = 2048;
const INTEGER_PATTERN = /^-?\d+$/;
const MAX_SUBJECT_LENGTH = 140;
const MIN_MESSAGE_LENGTH = 6;
const MAX_EMAIL_MESSAGE_LENGTH = 20000;
const MAX_SMS_MESSAGE_LENGTH = 140;

export const CODE_PLACEHOLDER = '{####}';
export const USERNAME_PLACEHOLDER = '{username}';
/** {##Verify Email##}: the link text sits between the markers and cannot be empty. */
export const LINK_PLACEHOLDER_PATTERN = /\{##[^{}]+?##\}/;

const emailAddressSchema = z
  .string()
  .regex(EMAIL_ADDRESS_PATTERN, 'Enter an email address such as name@example.com');

// Every form sends only the settings that the user changed: one that is left out stays as it is

/** What the form was opened with, as the pool detail answers it. It is only compared. */
const loadedSettingsSchema = z.record(z.string(), z.string().nullable());

const emailSchema = z
  .object({
    sendingAccount: z.enum(['COGNITO_DEFAULT', 'DEVELOPER']),
    sourceArn: z.string().regex(SES_IDENTITY_ARN_PATTERN),
    fromEmailAddress: emailAddressSchema,
    fromSenderName: z
      .string()
      .min(1)
      .max(MAX_SENDER_NAME_LENGTH)
      .refine((name) => !/[<>]/.test(name), 'The sender name cannot contain < or >')
      .nullable(),
    replyToEmailAddress: emailAddressSchema.nullable(),
    configurationSet: z
      .string()
      .regex(CONFIGURATION_SET_PATTERN, 'Up to 64 letters, numbers, hyphens and underscores')
      .nullable(),
    loaded: loadedSettingsSchema,
  })
  .partial();

const smsSendingServiceSchema = z.enum(['SNS', 'EUMS_SMS']);
const indiaIdSchema = z.string().regex(INDIA_ID_PATTERN, 'Up to 50 characters without spaces');

const smsSchema = z
  .object({
    role: z.discriminatedUnion('type', [
      z.object({ type: z.literal('existing'), arn: z.string().regex(ROLE_ARN_PATTERN) }),
      z.object({
        type: z.literal('new'),
        name: z
          .string()
          .regex(ROLE_NAME_PATTERN, 'Up to 64 letters, numbers and the characters + = , . @ - _'),
      }),
    ]),
    externalId: z
      .string()
      .regex(
        EXTERNAL_ID_PATTERN,
        '2 to 1224 letters, numbers and the characters + = , . @ : / - _',
      ),
    sendingService: smsSendingServiceSchema,
    snsRegion: z.string().regex(REGION_PATTERN),
    originationIdentity: z
      .string()
      .regex(ORIGINATION_IDENTITY_PATTERN, 'Expected a phone number or an ARN')
      .nullable(),
    configurationSet: z
      .string()
      .regex(SMS_CONFIGURATION_SET_PATTERN, 'Expected the name of a configuration set')
      .nullable(),
    indiaEntityId: indiaIdSchema.nullable(),
    indiaTemplateId: indiaIdSchema.nullable(),
    // Null for a pool without an SMS configuration
    loaded: loadedSettingsSchema.nullable(),
  })
  .partial();

const passwordPolicySchema = z
  .object({
    minimumLength: z.number().int().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
    requireNumbers: z.boolean(),
    requireSymbols: z.boolean(),
    requireUppercase: z.boolean(),
    requireLowercase: z.boolean(),
    temporaryPasswordValidityDays: z.number().int().min(0).max(MAX_TEMPORARY_PASSWORD_DAYS),
    passwordHistorySize: z.number().int().min(1).max(MAX_PASSWORD_HISTORY).nullable(),
  })
  .partial();

const passkeySchema = z
  .object({
    userVerification: z.enum(['preferred', 'required']),
    relyingPartyId: z
      .string()
      .min(1)
      .max(MAX_RELYING_PARTY_ID_LENGTH)
      .regex(
        /^[a-zA-Z0-9.-]+$/,
        'The relying party ID is a domain name: letters, numbers, hyphens and periods',
      ),
  })
  .partial();

function isUnique(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

const signInFactorsSchema = z.object({
  allowedFirstAuthFactors: z
    .array(z.enum(FIRST_AUTH_FACTORS))
    .refine(isUnique, 'Each factor can be listed once')
    // The console keeps password sign-in; the emulator would accept a pool without it
    .refine((factors) => factors.includes('PASSWORD'), 'Password sign-in cannot be removed'),
  // The factors that the form was opened with
  loaded: z.array(z.string()).optional(),
});

const mfaSettingsSchema = z
  .object({
    enforcement: z.enum(MFA_ENFORCEMENTS),
    authenticatorApps: z.boolean(),
    email: z.boolean(),
  })
  .partial();

const mfaSchema = mfaSettingsSchema.extend({
  // The settings that the form was opened with
  loaded: mfaSettingsSchema.optional(),
});

const deviceTrackingSchema = z.object({
  mode: z.enum(DEVICE_TRACKING_MODES),
  challengeRequiredOnNewDevice: z.boolean().optional(),
});

const sessionTrackingSchema = z.object({
  isEnabled: z.boolean().optional(),
  maxSessionsPerUser: z.number().int().min(1).max(MAX_SESSIONS_PER_USER).optional(),
});

const accountRecoverySchema = z.discriminatedUnion('enabled', [
  z.object({ enabled: z.literal(false) }),
  z.object({ enabled: z.literal(true), deliveryMethod: z.enum(RECOVERY_DELIVERY_METHODS) }),
]);

const acrValueSchema = z
  .string()
  .max(MAX_ACR_VALUE_LENGTH)
  .regex(ACR_VALUE_PATTERN, 'Printable characters without spaces, quotes or backslashes');

const acrSchema = z.object({
  // Null puts a level back to its default value
  levels: z
    .strictObject({
      '1': acrValueSchema.nullable(),
      '2': acrValueSchema.nullable(),
      '3': acrValueSchema.nullable(),
      '4': acrValueSchema.nullable(),
    })
    .partial(),
});

const attributeVerificationSchema = z
  .object({
    attributesToVerify: z.array(z.enum(VERIFIABLE_ATTRIBUTES)).refine(isUnique),
    attributesRequireVerificationBeforeUpdate: z
      .array(z.enum(VERIFIABLE_ATTRIBUTES))
      .refine(isUnique),
    // The lists that the form was opened with
    loaded: z
      .object({
        attributesToVerify: z.array(z.string()),
        attributesRequireVerificationBeforeUpdate: z.array(z.string()),
      })
      .partial(),
  })
  .partial()
  .refine(
    ({ attributesToVerify, attributesRequireVerificationBeforeUpdate }) =>
      attributesToVerify === undefined ||
      attributesRequireVerificationBeforeUpdate === undefined ||
      attributesRequireVerificationBeforeUpdate.every((attribute) =>
        attributesToVerify.includes(attribute),
      ),
    {
      path: ['attributesRequireVerificationBeforeUpdate'],
      message: 'Only attributes that Cognito verifies can keep their original value',
    },
  );

const constraintValueSchema = z.string().regex(INTEGER_PATTERN, 'Enter a whole number').nullable();

const customAttributeSchema = z
  .object({
    name: z
      .string()
      .min(1)
      .max(MAX_CUSTOM_ATTRIBUTE_NAME_LENGTH)
      .regex(CUSTOM_ATTRIBUTE_NAME_PATTERN, 'Names cannot contain spaces'),
    dataType: z.enum(CUSTOM_ATTRIBUTE_TYPES),
    mutable: z.boolean(),
    minimum: constraintValueSchema,
    maximum: constraintValueSchema,
  })
  .superRefine((attribute, context) => {
    const hasConstraints = attribute.minimum !== null || attribute.maximum !== null;
    if (attribute.dataType === 'DateTime' || attribute.dataType === 'Boolean') {
      if (hasConstraints) {
        context.addIssue({ code: 'custom', message: `${attribute.dataType} has no min or max` });
      }
      return;
    }
    const minimum = attribute.minimum === null ? null : Number(attribute.minimum);
    const maximum = attribute.maximum === null ? null : Number(attribute.maximum);
    if (attribute.dataType === 'String') {
      for (const value of [minimum, maximum]) {
        if (value !== null && (value < 0 || value > MAX_STRING_ATTRIBUTE_LENGTH)) {
          context.addIssue({
            code: 'custom',
            message: `String lengths are between 0 and ${MAX_STRING_ATTRIBUTE_LENGTH}`,
          });
        }
      }
    }
    if (minimum !== null && maximum !== null && minimum > maximum) {
      context.addIssue({ code: 'custom', message: 'The minimum cannot be above the maximum' });
    }
  });

const customAttributesSchema = z.object({
  attributes: z
    .array(customAttributeSchema)
    .min(1)
    .max(MAX_CUSTOM_ATTRIBUTES_PER_REQUEST)
    .refine(
      (attributes) => isUnique(attributes.map((attribute) => attribute.name)),
      'Each custom attribute needs its own name',
    ),
});

const selfRegistrationSchema = z.object({ enabled: z.boolean() });

const subjectSchema = z.string().trim().min(1).max(MAX_SUBJECT_LENGTH);
const emailMessageSchema = z.string().min(MIN_MESSAGE_LENGTH).max(MAX_EMAIL_MESSAGE_LENGTH);
const smsMessageSchema = z.string().min(MIN_MESSAGE_LENGTH).max(MAX_SMS_MESSAGE_LENGTH);

const withCode = (schema: z.ZodString) =>
  schema.refine((message) => message.includes(CODE_PLACEHOLDER), {
    message: `The message must contain ${CODE_PLACEHOLDER}`,
  });
const withLink = (schema: z.ZodString) =>
  schema.refine((message) => LINK_PLACEHOLDER_PATTERN.test(message), {
    message: 'The message must contain a link placeholder such as {##Verify Email##}',
  });
const withUsernameAndCode = (schema: z.ZodString) =>
  withCode(schema).refine((message) => message.includes(USERNAME_PLACEHOLDER), {
    message: `The message must contain ${USERNAME_PLACEHOLDER}`,
  });

const verificationMessageSchema = z
  .object({
    defaultEmailOption: z.enum(VERIFICATION_TYPES),
    emailSubject: subjectSchema,
    emailMessage: withCode(emailMessageSchema),
    emailSubjectByLink: subjectSchema,
    emailMessageByLink: withLink(emailMessageSchema),
    smsMessage: withCode(smsMessageSchema),
  })
  .partial();

/** Cognito's own rule; the emulator does not check the invitation placeholders (probed). */
const invitationMessageSchema = z
  .object({
    emailSubject: subjectSchema,
    emailMessage: withUsernameAndCode(emailMessageSchema),
    smsMessage: withUsernameAndCode(smsMessageSchema),
  })
  .partial();

const mfaMessageSchema = z.object({ smsMessage: withCode(smsMessageSchema) });

export const authenticationSchemas = {
  email: emailSchema,
  sms: smsSchema,
  passwordPolicy: passwordPolicySchema,
  passkey: passkeySchema,
  signInFactors: signInFactorsSchema,
  mfa: mfaSchema,
  deviceTracking: deviceTrackingSchema,
  sessionTracking: sessionTrackingSchema,
  accountRecovery: accountRecoverySchema,
  acr: acrSchema,
  attributeVerification: attributeVerificationSchema,
  customAttributes: customAttributesSchema,
  selfRegistration: selfRegistrationSchema,
  verificationMessage: verificationMessageSchema,
  invitationMessage: invitationMessageSchema,
  mfaMessage: mfaMessageSchema,
};
