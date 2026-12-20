import { type TagDraft, toTagMap, validateTags } from '../../../utils/tags';
import type {
  ApiMapping,
  CreateDomainNameInput,
  DomainEndpointType,
  DomainKind,
  SecurityPolicy,
} from './domain-names-types';
import {
  hasMutualTlsErrors,
  type MutualTlsFormErrors,
  type MutualTlsFormValues,
  mutualTlsValuesOf,
  toMutualTlsInput,
  validateMutualTls,
} from './mutual-tls-model';

const MAX_DOMAIN_NAME_LENGTH = 253;
const MAX_MAPPING_PATH_LENGTH = 1024;
const DOMAIN_NAME_PATTERN = /^(\*\.)?([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]([a-z0-9-]*[a-z0-9])?$/;
const PATH_CHARACTERS = "A-Za-z0-9$\\-_.+!*'()";
const MAPPING_PATH_PATTERNS: Record<DomainKind, RegExp> = {
  http: new RegExp(`^[${PATH_CHARACTERS}]+(/[${PATH_CHARACTERS}]+)*$`),
  rest: new RegExp(`^[${PATH_CHARACTERS},]+$`),
};

export const MAPPING_PATH_CONSTRAINTS: Record<DomainKind, string> = {
  http: "Letters, numbers and $-_.+!*'(), with / between segments. Leave empty for the root.",
  rest: "One segment of letters, numbers and $-_.+!*'(),. Leave empty for the root.",
};

/** A private domain name needs a policy; this one lets every VPC endpoint call it. */
export const DEFAULT_PRIVATE_POLICY = JSON.stringify(
  {
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: '*',
        Action: 'execute-api:Invoke',
        Resource: 'execute-api:/*',
      },
    ],
  },
  null,
  2,
);

export interface DomainNameFormValues {
  kind: DomainKind;
  domainName: string;
  endpointType: DomainEndpointType;
  securityPolicy: SecurityPolicy;
  certificateArn: string | null;
  policy: string;
  /** Regional domain names only. */
  mutualTls: MutualTlsFormValues;
  tags: TagDraft[];
}

export interface DomainNameFormErrors {
  domainName?: string;
  certificateArn?: string;
  policy?: string;
  mutualTls: MutualTlsFormErrors;
  tags: Array<string | null>;
}

export function createDefaultDomainNameValues(): DomainNameFormValues {
  return {
    kind: 'rest',
    domainName: '',
    endpointType: 'REGIONAL',
    securityPolicy: 'TLS_1_2',
    certificateArn: null,
    policy: DEFAULT_PRIVATE_POLICY,
    mutualTls: mutualTlsValuesOf(),
    tags: [],
  };
}

function isJsonObject(text: string): boolean {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

function isPrivate(values: DomainNameFormValues): boolean {
  return values.kind === 'rest' && values.endpointType === 'PRIVATE';
}

/** takenNames: the public domain names of the same API type, which must be unique. */
export function validateDomainName(
  values: DomainNameFormValues,
  takenNames: ReadonlySet<string>,
): DomainNameFormErrors {
  const errors: DomainNameFormErrors = {
    tags: validateTags(values.tags),
    mutualTls: isPrivate(values) ? {} : validateMutualTls(values.mutualTls),
  };
  const domainName = values.domainName.trim();
  if (domainName === '') {
    errors.domainName = 'Enter a domain name.';
  } else if (domainName.length > MAX_DOMAIN_NAME_LENGTH) {
    errors.domainName = `Use at most ${MAX_DOMAIN_NAME_LENGTH} characters.`;
  } else if (!DOMAIN_NAME_PATTERN.test(domainName)) {
    errors.domainName = 'Enter a lower-case domain name such as api.example.com.';
  } else if (!isPrivate(values) && takenNames.has(domainName)) {
    errors.domainName = 'A domain name with this name already exists.';
  }
  if (!values.certificateArn) errors.certificateArn = 'Choose an ACM certificate.';
  if (isPrivate(values) && !isJsonObject(values.policy)) {
    errors.policy = 'Enter the policy as a JSON object.';
  }
  return errors;
}

export function hasDomainNameErrors(errors: DomainNameFormErrors): boolean {
  return (
    errors.domainName !== undefined ||
    errors.certificateArn !== undefined ||
    errors.policy !== undefined ||
    hasMutualTlsErrors(errors.mutualTls) ||
    errors.tags.some((message) => message !== null)
  );
}

export function buildCreateDomainNameInput(values: DomainNameFormValues): CreateDomainNameInput {
  const isRest = values.kind === 'rest';
  return {
    kind: values.kind,
    domainName: values.domainName.trim(),
    // HTTP and WebSocket APIs take only regional domain names with TLS 1.2
    endpointType: isRest ? values.endpointType : 'REGIONAL',
    securityPolicy: isRest ? values.securityPolicy : 'TLS_1_2',
    certificateArn: values.certificateArn ?? '',
    policy: isPrivate(values) ? values.policy : undefined,
    ...(isPrivate(values) ? {} : toCreateMutualTls(values.mutualTls)),
    tags: toTagMap(values.tags),
  };
}

function toCreateMutualTls(
  values: MutualTlsFormValues,
): Pick<CreateDomainNameInput, 'mutualTls' | 'ownershipVerificationCertificateArn'> {
  const { mutualTls, ownershipVerificationCertificateArn } = toMutualTlsInput(values);
  return mutualTls ? { mutualTls, ownershipVerificationCertificateArn } : {};
}

export interface ApiMappingFormValues {
  apiId: string | null;
  stage: string | null;
  path: string;
}

export interface ApiMappingFormErrors {
  apiId?: string;
  stage?: string;
  path?: string;
}

/** otherMappings: the domain's mappings without the one being edited. */
export function validateApiMapping(
  kind: DomainKind,
  values: ApiMappingFormValues,
  otherMappings: readonly ApiMapping[],
): ApiMappingFormErrors {
  const errors: ApiMappingFormErrors = {};
  if (!values.apiId) errors.apiId = 'Choose an API.';
  if (!values.stage) errors.stage = 'Choose a stage.';
  const path = values.path.trim();
  if (path.length > MAX_MAPPING_PATH_LENGTH) {
    errors.path = `Use at most ${MAX_MAPPING_PATH_LENGTH} characters.`;
  } else if (path !== '' && !MAPPING_PATH_PATTERNS[kind].test(path)) {
    errors.path = MAPPING_PATH_CONSTRAINTS[kind];
  } else if (otherMappings.some((mapping) => mapping.path === path)) {
    errors.path = 'Another API mapping uses this path.';
  }
  return errors;
}

export function hasApiMappingErrors(errors: ApiMappingFormErrors): boolean {
  return Object.values(errors).some((message) => message !== undefined);
}
