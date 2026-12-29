export const PARAMETER_TYPES = ['String', 'StringList', 'SecureString'] as const;
export type ParameterType = (typeof PARAMETER_TYPES)[number];

/** Of a stored parameter. Intelligent-Tiering is a way to choose between the two. */
export const PARAMETER_TIERS = ['Standard', 'Advanced'] as const;
export type ParameterTier = (typeof PARAMETER_TIERS)[number];

export interface ParameterSummary {
  name: string;
  arn: string | null;
  type: string | null;
  tier: string | null;
  dataType: string | null;
  version: number;
  description: string;
  /** The KMS key of a SecureString as it was chosen: an alias, a key ID or a key ARN. */
  keyId: string | null;
  allowedPattern: string | null;
  lastModifiedDate: string | null;
  /** Null for the public parameters of AWS. */
  lastModifiedUser: string | null;
}

export interface ParameterPolicy {
  /** Expiration, ExpirationNotification or NoChangeNotification. */
  type: string;
  /** The policy as JSON. */
  text: string;
  /** Pending, Finished, Failed or InProgress. */
  status: string | null;
}

export interface ParameterDetail extends ParameterSummary {
  policies: ParameterPolicy[];
  /** Null for a SecureString. */
  value: string | null;
}

export interface ParameterValue {
  value: string;
  version: number;
}

export interface ParameterVersion {
  version: number;
  tier: string | null;
  labels: string[];
  keyId: string | null;
  lastModifiedDate: string | null;
  lastModifiedUser: string | null;
}

/** A filter in the format of the API: several of them all have to match. */
export interface ParameterFilter {
  /** Name, Tier, Type, KeyId, DataType, Path or "tag:<key>". */
  key: string;
  option?: 'Equals' | 'BeginsWith' | 'Contains' | 'OneLevel' | 'Recursive';
  values?: string[];
}

/** A policy as AWS writes it. */
export interface AwsParameterPolicy {
  Type: string;
  Version: string;
  Attributes: Record<string, string>;
}

/** What a new version of a parameter can change. */
export interface ParameterChanges {
  value?: string;
  description?: string;
  tier?: ParameterTier;
  dataType?: string;
  keyId?: string;
  allowedPattern?: string;
  /** Replaces all of them; an empty list takes them away. */
  policies?: AwsParameterPolicy[];
}

export interface CreateParameterInput extends ParameterChanges {
  name: string;
  type: ParameterType;
  value: string;
  tags?: Record<string, string>;
}

export interface UpdateParameterInput extends ParameterChanges {
  loaded: Pick<ParameterSummary, 'version' | 'lastModifiedDate'>;
}

export interface SavedParameter {
  name: string;
  version: number;
  tier: string | null;
}

export interface UpdatedParameter extends SavedParameter {
  /** A version that another client saved during this save, which this one replaced. */
  replacedVersion: number | null;
}

export interface DeletedParameters {
  deletedNames: string[];
  missingNames: string[];
  /** What is still there after a deletion that stopped halfway. */
  failure: { names: string[]; message: string } | null;
}

export interface TagsChange {
  tags: Record<string, string>;
  loaded: Record<string, string>;
}

export interface LabelsChange {
  labels: string[];
  loaded: string[];
}

export interface ParameterStoreSettings {
  /** Standard, Advanced or Intelligent-Tiering. */
  defaultTier: string;
  highThroughput: boolean;
}
