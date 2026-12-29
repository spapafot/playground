import type {
  Parameter,
  ParameterHistory,
  ParameterInlinePolicy,
  ParameterMetadata,
} from '@aws-sdk/client-ssm';

export const SECURE_STRING = 'SecureString';

export interface ParameterSummary {
  name: string;
  arn: string | null;
  /** String, StringList or SecureString. */
  type: string | null;
  tier: string | null;
  dataType: string | null;
  version: number;
  description: string;
  /** The KMS key of a SecureString as it was chosen: an alias, a key ID or a key ARN. */
  keyId: string | null;
  allowedPattern: string | null;
  /** ISO 8601. */
  lastModifiedDate: string | null;
  /** Null for the public parameters of AWS. */
  lastModifiedUser: string | null;
}

export interface ParameterPolicyDto {
  /** Expiration, ExpirationNotification or NoChangeNotification. */
  type: string;
  /** The policy as JSON. */
  text: string;
  /** Pending, Finished, Failed or InProgress. */
  status: string | null;
}

export interface ParameterDetail extends ParameterSummary {
  policies: ParameterPolicyDto[];
  /** Null for a SecureString: only the value route answers its plain text. */
  value: string | null;
}

export interface ParameterValueDto {
  value: string;
  version: number;
}

/** Without the value, which a SecureString would answer encrypted. */
export interface ParameterVersionDto {
  version: number;
  tier: string | null;
  labels: string[];
  keyId: string | null;
  lastModifiedDate: string | null;
  lastModifiedUser: string | null;
}

/** The emulator answers the start of 1970 for public parameters, which have no date there. */
function toIso(date: Date | undefined): string | null {
  return date?.getTime() ? date.toISOString() : null;
}

export function toParameterSummary(parameter: ParameterMetadata): ParameterSummary {
  return {
    name: parameter.Name ?? '',
    arn: parameter.ARN ?? null,
    type: parameter.Type ?? null,
    tier: parameter.Tier ?? null,
    dataType: parameter.DataType ?? null,
    version: parameter.Version ?? 0,
    description: parameter.Description ?? '',
    keyId: parameter.KeyId ?? null,
    allowedPattern: parameter.AllowedPattern ?? null,
    lastModifiedDate: toIso(parameter.LastModifiedDate),
    lastModifiedUser: parameter.LastModifiedUser ?? null,
  };
}

function toPolicy(policy: ParameterInlinePolicy): ParameterPolicyDto {
  return {
    type: policy.PolicyType ?? '',
    text: policy.PolicyText ?? '',
    status: policy.PolicyStatus ?? null,
  };
}

export function toParameterDetail(
  metadata: ParameterMetadata,
  value: string | null,
): ParameterDetail {
  return {
    ...toParameterSummary(metadata),
    policies: (metadata.Policies ?? []).map(toPolicy),
    value,
  };
}

export function toParameterValue(parameter: Parameter | undefined): ParameterValueDto {
  return { value: parameter?.Value ?? '', version: parameter?.Version ?? 0 };
}

export function toParameterVersion(version: ParameterHistory): ParameterVersionDto {
  return {
    version: version.Version ?? 0,
    tier: version.Tier ?? null,
    labels: version.Labels ?? [],
    keyId: version.KeyId ?? null,
    lastModifiedDate: toIso(version.LastModifiedDate),
    lastModifiedUser: version.LastModifiedUser ?? null,
  };
}
