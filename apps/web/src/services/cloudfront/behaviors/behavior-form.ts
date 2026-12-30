import { errorsOfChanges, type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import { VIEWER_PROTOCOL_LABELS } from '../cloudfront-format';
import type {
  Behavior,
  FunctionField,
  LegacyCacheSettings,
  PolicyOptions,
} from '../cloudfront-types';
import {
  describeFunctions,
  type FunctionChoice,
  fromFunctionChoices,
  functionErrors,
  NO_FUNCTIONS,
  toFunctionChoices,
  VIEWER_FUNCTION_FIELDS,
} from './function-choice';
import {
  describeViewerAccess,
  EVERYBODY,
  fromViewerAccess,
  keyGroupsError,
  toViewerAccess,
  VIEWER_ACCESS_FIELDS,
  type ViewerAccessValues,
} from './viewer-access';

const MAX_PATTERN_LENGTH = 255;
const PATH_PATTERN = /^[A-Za-z0-9_\-.*$/~"'@:+&?]+$/;
const ALL_HEADERS = '*';
const OPTIONS = 'OPTIONS';

export const CACHING_OPTIMIZED = '658327ea-f89d-4fab-a63d-7e88639e58f6';
export const CACHING_DISABLED = '4135ea2d-6df8-44a3-9df3-4b5a84be39ad';
export const ALL_VIEWER_EXCEPT_HOST = 'b689b0a8-53d0-40ab-baf2-68738e2966ac';

export const READ_METHODS = ['GET', 'HEAD'];
export const ALL_METHODS = ['GET', 'HEAD', OPTIONS, 'PUT', 'POST', 'PATCH', 'DELETE'];
/** CloudFront takes only these three sets. */
export const METHOD_SETS = [READ_METHODS, [...READ_METHODS, OPTIONS], ALL_METHODS];

export const CACHE_MODE_LABELS = {
  policies: 'Cache policy and origin request policy (recommended)',
  legacy: 'Legacy cache settings',
};
export const OBJECT_CACHING_LABELS = { origin: 'Use origin cache headers', custom: 'Customize' };

/** What the console means with "Use origin cache headers". */
const ORIGIN_TTLS = { minTtl: 0, defaultTtl: 86_400, maxTtl: 31_536_000 };

export interface BehaviorValues extends Record<FunctionField, FunctionChoice>, ViewerAccessValues {
  pathPattern: string;
  targetOriginId: string;
  isCompressed: boolean;
  viewerProtocolPolicy: string;
  allowedMethods: string[];
  cachesOptions: boolean;
  usesPolicies: boolean;
  cachePolicyId: string | null;
  originRequestPolicyId: string | null;
  responseHeadersPolicyId: string | null;
  headers: 'none' | 'some' | 'all';
  /** One in each line, as the two below. */
  headerNames: string;
  queryStrings: 'none' | 'some' | 'all';
  queryStringNames: string;
  cookies: 'none' | 'some' | 'all';
  cookieNames: string;
  usesOriginTtls: boolean;
  minTtl: string;
  maxTtl: string;
  defaultTtl: string;
  isSmoothStreaming: boolean;
}

export type BehaviorErrors = Partial<
  Record<
    | 'pathPattern'
    | 'targetOriginId'
    | 'cachePolicyId'
    | 'headerNames'
    | 'queryStringNames'
    | 'cookieNames'
    | 'minTtl'
    | 'maxTtl'
    | 'defaultTtl'
    | 'trustedKeyGroupIds'
    | FunctionField,
    string
  >
>;

/** What the console preselects, also for the customized cache settings of its wizard. */
export const NEW_BEHAVIOR_VALUES: BehaviorValues = {
  pathPattern: '',
  targetOriginId: '',
  isCompressed: true,
  viewerProtocolPolicy: 'redirect-to-https',
  allowedMethods: READ_METHODS,
  cachesOptions: false,
  usesPolicies: true,
  cachePolicyId: CACHING_DISABLED,
  originRequestPolicyId: null,
  responseHeadersPolicyId: null,
  headers: 'none',
  headerNames: '',
  queryStrings: 'none',
  queryStringNames: '',
  cookies: 'none',
  cookieNames: '',
  usesOriginTtls: true,
  minTtl: String(ORIGIN_TTLS.minTtl),
  maxTtl: String(ORIGIN_TTLS.maxTtl),
  defaultTtl: String(ORIGIN_TTLS.defaultTtl),
  isSmoothStreaming: false,
  ...EVERYBODY,
  ...NO_FUNCTIONS,
};

function linesOf(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function toLegacyValues(legacy: LegacyCacheSettings) {
  const { minTtl, defaultTtl, maxTtl } = legacy;
  const hasAllHeaders = legacy.headers.includes(ALL_HEADERS);
  const someHeaders = legacy.headers.length > 0 ? 'some' : 'none';
  return {
    headers: hasAllHeaders ? 'all' : someHeaders,
    headerNames: hasAllHeaders ? '' : legacy.headers.join('\n'),
    queryStrings: legacy.queryStrings,
    queryStringNames: legacy.queryStringNames.join('\n'),
    cookies: legacy.cookies === 'whitelist' ? 'some' : (legacy.cookies as 'none' | 'all'),
    cookieNames: legacy.cookieNames.join('\n'),
    usesOriginTtls:
      minTtl === ORIGIN_TTLS.minTtl &&
      defaultTtl === ORIGIN_TTLS.defaultTtl &&
      maxTtl === ORIGIN_TTLS.maxTtl,
    minTtl: String(minTtl),
    defaultTtl: String(defaultTtl),
    maxTtl: String(maxTtl),
  } as const;
}

export function toBehaviorValues(behavior: Behavior | undefined): BehaviorValues {
  if (!behavior) return NEW_BEHAVIOR_VALUES;
  return {
    ...NEW_BEHAVIOR_VALUES,
    pathPattern: behavior.pathPattern ?? '',
    targetOriginId: behavior.targetOriginId,
    isCompressed: behavior.isCompressed,
    viewerProtocolPolicy: behavior.viewerProtocolPolicy,
    allowedMethods: behavior.allowedMethods,
    cachesOptions: behavior.cachedMethods.includes(OPTIONS),
    usesPolicies: behavior.legacyCache === null,
    cachePolicyId: behavior.cachePolicyId,
    originRequestPolicyId: behavior.originRequestPolicyId,
    responseHeadersPolicyId: behavior.responseHeadersPolicyId,
    ...(behavior.legacyCache && toLegacyValues(behavior.legacyCache)),
    isSmoothStreaming: behavior.isSmoothStreaming,
    ...toViewerAccess(behavior),
    ...toFunctionChoices(behavior),
  };
}

function toLegacyCache(values: BehaviorValues): LegacyCacheSettings {
  const someHeaders = values.headers === 'some' ? linesOf(values.headerNames) : [];
  return {
    headers: values.headers === 'all' ? [ALL_HEADERS] : someHeaders,
    queryStrings: values.queryStrings,
    queryStringNames: values.queryStrings === 'some' ? linesOf(values.queryStringNames) : [],
    cookies: values.cookies === 'some' ? 'whitelist' : values.cookies,
    cookieNames: values.cookies === 'some' ? linesOf(values.cookieNames) : [],
    ...(values.usesOriginTtls
      ? ORIGIN_TTLS
      : {
          minTtl: Number(values.minTtl),
          defaultTtl: Number(values.defaultTtl),
          maxTtl: Number(values.maxTtl),
        }),
  };
}

export function cachedMethodsOf({ cachesOptions, allowedMethods }: BehaviorValues): string[] {
  return cachesOptions && allowedMethods.includes(OPTIONS)
    ? [...READ_METHODS, OPTIONS]
    : READ_METHODS;
}

/** `isDefault` is the behavior without a path pattern. */
export function fromBehaviorValues(values: BehaviorValues, isDefault: boolean): Behavior {
  const { usesPolicies } = values;
  return {
    pathPattern: isDefault ? null : values.pathPattern.trim(),
    targetOriginId: values.targetOriginId,
    isCompressed: values.isCompressed,
    viewerProtocolPolicy: values.viewerProtocolPolicy,
    allowedMethods: values.allowedMethods,
    cachedMethods: cachedMethodsOf(values),
    cachePolicyId: usesPolicies ? values.cachePolicyId : null,
    originRequestPolicyId: usesPolicies ? values.originRequestPolicyId : null,
    responseHeadersPolicyId: values.responseHeadersPolicyId,
    legacyCache: usesPolicies ? null : toLegacyCache(values),
    isSmoothStreaming: values.isSmoothStreaming,
    ...fromViewerAccess(values),
    ...fromFunctionChoices(values),
  };
}

function describeLegacyCache(values: BehaviorValues): FieldTexts {
  const namesOf = (choice: 'none' | 'some' | 'all', names: string) => {
    if (choice === 'some') return linesOf(names).join(', ');
    return choice === 'all' ? 'All' : 'None';
  };
  return {
    Headers: namesOf(values.headers, values.headerNames),
    'Query strings': namesOf(values.queryStrings, values.queryStringNames),
    Cookies: namesOf(values.cookies, values.cookieNames),
    'Object caching': OBJECT_CACHING_LABELS[values.usesOriginTtls ? 'origin' : 'custom'],
    ...(!values.usesOriginTtls && {
      'Minimum TTL': values.minTtl,
      'Maximum TTL': values.maxTtl,
      'Default TTL': values.defaultTtl,
    }),
  };
}

/**
 * What the fields say. It names each member of a group that is saved together, because a save can
 * replace one that the user didn't touch.
 */
export function describeBehavior(
  values: BehaviorValues,
  {
    policyName,
    keyGroupName,
  }: {
    policyName: (kind: keyof PolicyOptions, id: string | null) => string | null;
    keyGroupName: (id: string) => string;
  },
): FieldTexts {
  return {
    'Path pattern': values.pathPattern,
    'Origin and origin groups': values.targetOriginId,
    'Compress objects automatically': values.isCompressed ? 'Yes' : 'No',
    'Viewer protocol policy':
      VIEWER_PROTOCOL_LABELS[values.viewerProtocolPolicy] ?? values.viewerProtocolPolicy,
    'Allowed HTTP methods': values.allowedMethods.join(', '),
    'Cache HTTP methods': cachedMethodsOf(values).join(', '),
    ...describeViewerAccess(values, keyGroupName),
    'Cache key and origin requests': CACHE_MODE_LABELS[values.usesPolicies ? 'policies' : 'legacy'],
    ...(values.usesPolicies
      ? {
          'Cache policy': policyName('cachePolicies', values.cachePolicyId) ?? '',
        }
      : describeLegacyCache(values)),
    // Legacy settings can have one too, which another client stored
    'Origin request policy':
      policyName('originRequestPolicies', values.originRequestPolicyId) ?? '',
    'Response headers policy':
      policyName('responseHeadersPolicies', values.responseHeadersPolicyId) ?? '',
    'Smooth streaming': values.isSmoothStreaming ? 'Yes' : 'No',
    ...describeFunctions(values),
  };
}

function patternError(pathPattern: string, takenPatterns: readonly string[]): string | undefined {
  const pattern = pathPattern.trim();
  if (!pattern) return 'Enter a path pattern, such as /images/*.jpg.';
  if (pattern.length > MAX_PATTERN_LENGTH || !PATH_PATTERN.test(pattern)) {
    return `Enter a path pattern with up to ${MAX_PATTERN_LENGTH} characters and without blanks, such as /images/*.jpg.`;
  }
  return takenPatterns.includes(pattern)
    ? 'Another behavior of the distribution has this path pattern.'
    : undefined;
}

function legacyErrors(values: BehaviorValues): BehaviorErrors {
  const errors: BehaviorErrors = {};
  if (values.headers === 'some' && linesOf(values.headerNames).length === 0) {
    errors.headerNames = 'Enter at least one header.';
  }
  if (values.queryStrings === 'some' && linesOf(values.queryStringNames).length === 0) {
    errors.queryStringNames = 'Enter at least one query string.';
  }
  if (values.cookies === 'some' && linesOf(values.cookieNames).length === 0) {
    errors.cookieNames = 'Enter at least one cookie.';
  }
  if (values.usesOriginTtls) return errors;
  for (const field of ['minTtl', 'maxTtl', 'defaultTtl'] as const) {
    if (!/^\d+$/.test(values[field].trim())) errors[field] = 'Enter a whole number of seconds.';
  }
  const [min, max, usual] = [values.minTtl, values.maxTtl, values.defaultTtl].map(Number);
  if (min === undefined || max === undefined || usual === undefined) return errors;
  if (min > max) errors.maxTtl ??= "The maximum TTL can't be less than the minimum TTL.";
  else if (usual < min || usual > max) {
    errors.defaultTtl ??= 'Enter a value from the minimum to the maximum TTL.';
  }
  return errors;
}

export function validateBehavior(
  values: BehaviorValues,
  opened: BehaviorValues | undefined,
  { isDefault, takenPatterns }: { isDefault: boolean; takenPatterns: readonly string[] },
): BehaviorErrors {
  const pathPattern = isDefault ? undefined : patternError(values.pathPattern, takenPatterns);
  const groupsError = keyGroupsError(values);
  const errors: BehaviorErrors = {
    ...(pathPattern && { pathPattern }),
    ...(!values.targetOriginId && { targetOriginId: 'Choose an origin or an origin group.' }),
    ...(values.usesPolicies
      ? !values.cachePolicyId && { cachePolicyId: 'Choose a cache policy.' }
      : legacyErrors(values)),
    ...(groupsError && { trustedKeyGroupIds: groupsError }),
    ...functionErrors(values),
  };
  const ttlFields = ['minTtl', 'maxTtl', 'defaultTtl', 'usesOriginTtls', 'usesPolicies'] as const;
  return errorsOfChanges(errors, values, opened, {
    cachePolicyId: ['cachePolicyId', 'usesPolicies'],
    headerNames: ['headerNames', 'headers', 'usesPolicies'],
    queryStringNames: ['queryStringNames', 'queryStrings', 'usesPolicies'],
    cookieNames: ['cookieNames', 'cookies', 'usesPolicies'],
    minTtl: ttlFields,
    maxTtl: ttlFields,
    defaultTtl: ttlFields,
    trustedKeyGroupIds: VIEWER_ACCESS_FIELDS,
    viewerResponseFunction: VIEWER_FUNCTION_FIELDS,
  });
}

/** Fields that make sense only together, as the API groups them too. */
export function reapplyBehavior(
  opened: BehaviorValues,
  current: BehaviorValues,
  reopened: BehaviorValues,
): BehaviorValues {
  const values = reapplyFields(opened, current, reopened, [
    ['allowedMethods', 'cachesOptions'],
    VIEWER_FUNCTION_FIELDS,
    VIEWER_ACCESS_FIELDS,
    [
      'usesPolicies',
      'cachePolicyId',
      'originRequestPolicyId',
      'headers',
      'headerNames',
      'queryStrings',
      'queryStringNames',
      'cookies',
      'cookieNames',
      'usesOriginTtls',
      'minTtl',
      'maxTtl',
      'defaultTtl',
    ],
  ]);
  // The legacy settings don't show the policy, so a save keeps the stored one
  return values.usesPolicies || reopened.usesPolicies
    ? values
    : { ...values, originRequestPolicyId: reopened.originRequestPolicyId };
}
