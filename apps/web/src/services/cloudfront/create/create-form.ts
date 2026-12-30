import { type TagDraft, toTagMap, validateTags } from '../../../utils/tags';
import {
  ALL_METHODS,
  ALL_VIEWER_EXCEPT_HOST,
  type BehaviorErrors,
  type BehaviorValues,
  CACHING_OPTIMIZED,
  fromBehaviorValues,
  NEW_BEHAVIOR_VALUES,
  validateBehavior,
} from '../behaviors/behavior-form';
import type { CreateDistributionInput, OriginOptionKind } from '../cloudfront-types';
import {
  controlTypeOf,
  fromOriginValues,
  NEW_ORIGIN_VALUES,
  type OriginErrors,
  type OriginValues,
  protocolFor,
  validateOrigin,
} from '../origins/origin-form';
import {
  NO_WEB_ACL_VALUES,
  toWebAclChoice,
  validateWebAcl,
  type WebAclValues,
} from '../security/web-acl-form';

const NAME_TAG = 'Name';
const MAX_NAME_LENGTH = 256;
const MAX_DESCRIPTION_LENGTH = 128;

export type OriginType = OriginOptionKind | 'other';

export interface OriginTypeTexts {
  label: string;
  description: string;
  /** The label of the field with the domain name. */
  originLabel: string;
  /** "Use recommended cache settings tailored to serving ... content" */
  contentLabel: string;
  placeholder: string;
}

export const ORIGIN_TYPES: Readonly<Record<OriginType, OriginTypeTexts>> = {
  s3: {
    label: 'Amazon S3',
    description:
      'Deliver static assets like files and images, statically generated websites or single page applications (SPA).',
    originLabel: 'S3 origin',
    contentLabel: 'S3',
    placeholder: 'example-bucket.s3.us-east-1.amazonaws.com',
  },
  'load-balancer': {
    label: 'Elastic Load Balancer',
    description:
      'Deliver applications hosted behind ELB such as dynamic websites, web services, and APIs.',
    originLabel: 'Elastic Load Balancing origin',
    contentLabel: 'Elastic Load Balancing',
    placeholder: 'Choose a load balancer',
  },
  'api-gateway': {
    label: 'API Gateway',
    description: 'Deliver API endpoints for REST and HTTP APIs hosted on API Gateway.',
    originLabel: 'API Gateway origin',
    contentLabel: 'API Gateway',
    placeholder: 'Choose an API',
  },
  'lambda-function-url': {
    label: 'Lambda function URL',
    description: 'Use the URL of a Lambda function as your origin to run code at the origin.',
    originLabel: 'Lambda function URL origin',
    contentLabel: 'Lambda function URL',
    placeholder: 'Choose a function URL',
  },
  other: {
    label: 'Other',
    description: 'Refer to any origin of the emulator through its domain name.',
    originLabel: 'Custom origin',
    contentLabel: 'custom origin',
    placeholder: 'example.com',
  },
};

export interface CreateValues {
  name: string;
  description: string;
  tags: TagDraft[];
  originType: OriginType;
  origin: OriginValues;
  grantsAccess: boolean;
  customizesOrigin: boolean;
  customizesCache: boolean;
  behavior: BehaviorValues;
  webAcl: WebAclValues;
}

export interface GetStartedErrors {
  name?: string;
  description?: string;
  tags: (string | null)[];
}

/** The access is no choice of the origin's own here: "Allow private access" makes the control. */
const WIZARD_ORIGIN: OriginValues = { ...NEW_ORIGIN_VALUES, access: 'public' };

/** The cache settings that the console recommends for a type of origin. */
export function recommendedBehavior(originType: OriginType): BehaviorValues {
  return originType === 's3'
    ? { ...NEW_BEHAVIOR_VALUES, cachePolicyId: CACHING_OPTIMIZED }
    : {
        ...NEW_BEHAVIOR_VALUES,
        allowedMethods: ALL_METHODS,
        originRequestPolicyId: ALL_VIEWER_EXCEPT_HOST,
      };
}

export function initialValues(): CreateValues {
  return {
    name: '',
    description: '',
    tags: [],
    originType: 's3',
    origin: WIZARD_ORIGIN,
    grantsAccess: true,
    customizesOrigin: false,
    customizesCache: false,
    behavior: NEW_BEHAVIOR_VALUES,
    webAcl: NO_WEB_ACL_VALUES,
  };
}

/** Another type starts over: the domain name and the customized settings belong to the old one. */
export function withOriginType(values: CreateValues, originType: OriginType): CreateValues {
  return {
    ...initialValues(),
    name: values.name,
    description: values.description,
    tags: values.tags,
    webAcl: values.webAcl,
    originType,
  };
}

export function withDomainName(values: CreateValues, domainName: string): CreateValues {
  return {
    ...values,
    origin: {
      ...values.origin,
      domainName,
      name: domainName,
      protocolPolicy: protocolFor(domainName),
    },
  };
}

/** What the create sends for the origin: the recommended settings unless the user opened them. */
export function originOf({ customizesOrigin, origin }: CreateValues): OriginValues {
  if (customizesOrigin) return origin;
  const { domainName, name, path, protocolPolicy } = origin;
  return { ...WIZARD_ORIGIN, domainName, name, path, protocolPolicy };
}

export function behaviorOf(values: CreateValues): BehaviorValues {
  return values.customizesCache ? values.behavior : recommendedBehavior(values.originType);
}

export function canGrantAccess({ origin }: CreateValues): boolean {
  return controlTypeOf(origin.domainName, undefined) !== undefined;
}

export function validateGetStarted({ name, description, tags }: CreateValues): GetStartedErrors {
  const isNameTagTaken = tags.map(({ key }) => key.trim() === NAME_TAG);
  return {
    ...((!name.trim() || name.trim().length > MAX_NAME_LENGTH) && {
      name: `Enter a name with up to ${MAX_NAME_LENGTH} characters.`,
    }),
    ...(description.length > MAX_DESCRIPTION_LENGTH && {
      description: `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`,
    }),
    tags: validateTags(tags).map(
      (error, index) =>
        error ?? (isNameTagTaken[index] ? 'The distribution name is stored in this tag.' : null),
    ),
  };
}

export function validateOriginStep(values: CreateValues): {
  origin: OriginErrors;
  behavior: BehaviorErrors;
} {
  return {
    origin: validateOrigin(originOf(values), undefined, { takenNames: [], stored: undefined }),
    behavior: validateBehavior(
      { ...behaviorOf(values), targetOriginId: values.origin.name },
      undefined,
      { isDefault: true, takenPatterns: [] },
    ),
  };
}

export function isStepValid(stepIndex: number, values: CreateValues): boolean {
  if (stepIndex === 0) {
    const { name, description, tags } = validateGetStarted(values);
    return !name && !description && tags.every((error) => error === null);
  }
  if (stepIndex === 1) {
    const { origin, behavior } = validateOriginStep(values);
    // The name of the origin is its domain name, so an error in it is one of the domain name
    return [origin, behavior].every((errors) => Object.keys(errors).length === 0);
  }
  return stepIndex !== 2 || !validateWebAcl(values.webAcl).arn;
}

export function toCreateInput(values: CreateValues): CreateDistributionInput {
  const origin = fromOriginValues(originOf(values), undefined);
  return {
    name: values.name.trim(),
    description: values.description,
    tags: toTagMap(values.tags),
    origin,
    behavior: { ...fromBehaviorValues(behaviorOf(values), true), targetOriginId: origin.id },
    grantsOriginAccess: values.grantsAccess && canGrantAccess(values),
    webAcl: toWebAclChoice(values.webAcl),
  };
}
