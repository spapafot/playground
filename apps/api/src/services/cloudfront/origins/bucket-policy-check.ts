import type { PolicyStatement } from '../../shared/resource-policy.js';

export const CLOUDFRONT_PRINCIPAL = 'cloudfront.amazonaws.com';
const READ_ACTION = 's3:getobject';
const ACCOUNT_ARN_INDEX = 4;
/** A policy variable, such as ${aws:SourceAccount}. Its value isn't known before a request. */
const VARIABLE_START = '${';

/** What a bucket policy says about the requests of a distribution for its objects. */
export interface BucketAccess {
  /** "unclear": for a part of the objects, or by a rule that this check doesn't know. */
  access: 'granted' | 'missing' | 'denied' | 'unclear';
  /** Whether one more statement would help. */
  canGrant: boolean;
}

interface OriginRequests {
  distributionArn: string;
  bucketName: string;
  /** The path that CloudFront puts before the path of a request, such as "/images". */
  originPath: string;
}

/** Whether something applies to every request, to none, or to some or perhaps. */
type Match = 'yes' | 'no' | 'maybe';

function all(matches: readonly Match[]): Match {
  if (matches.includes('no')) return 'no';
  return matches.includes('maybe') ? 'maybe' : 'yes';
}

function some(matches: readonly Match[]): Match {
  if (matches.includes('yes')) return 'yes';
  return matches.includes('maybe') ? 'maybe' : 'no';
}

/** Policies have a single value or a list in most places. */
function textsOf(value: unknown): string[] {
  if (value === undefined) return [];
  return (Array.isArray(value) ? value : [value]).map(String);
}

/** "*" stands for any text and "?" for one character. */
function matchesPattern(pattern: string, text: string): boolean {
  const source = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*+/g, '.*')
    .replaceAll('?', '.');
  return new RegExp(`^${source}$`).test(text);
}

function matchPrincipal({ Principal, NotPrincipal }: PolicyStatement): Match {
  if (NotPrincipal !== undefined) return 'maybe';
  if (Principal === '*') return 'yes';
  const { Service, AWS } = (Principal ?? {}) as { Service?: unknown; AWS?: unknown };
  const services = textsOf(Service);
  const isEverybody = services.includes('*') || textsOf(AWS).includes('*');
  return isEverybody || services.includes(CLOUDFRONT_PRINCIPAL) ? 'yes' : 'no';
}

function matchAction({ Action, NotAction }: PolicyStatement): Match {
  const isNamed = textsOf(NotAction ?? Action).some((action) =>
    matchesPattern(action.toLowerCase(), READ_ACTION),
  );
  return isNamed === (NotAction === undefined) ? 'yes' : 'no';
}

/** `objectsArn` is what the ARNs of all objects begin with that the origin can answer with. */
function matchResource({ Resource, NotResource }: PolicyStatement, objectsArn: string): Match {
  if (NotResource !== undefined) return 'maybe';
  return some(
    textsOf(Resource).map((resource) => {
      if (resource.includes(VARIABLE_START)) return 'maybe';
      if (resource.endsWith('*') && matchesPattern(resource, objectsArn)) return 'yes';
      const start = resource.split(/[*?]/, 1)[0] ?? '';
      const hasWildcard = start !== resource;
      const hasSome = start.startsWith(objectsArn) || (hasWildcard && objectsArn.startsWith(start));
      return hasSome ? 'maybe' : 'no';
    }),
  );
}

const OPERATORS = new Map<string, (expected: string, actual: string) => boolean>([
  ['StringEquals', (expected, actual) => expected === actual],
  ['StringEqualsIgnoreCase', (expected, actual) => expected.toLowerCase() === actual.toLowerCase()],
  ['StringLike', matchesPattern],
  ['ArnEquals', matchesPattern],
  ['ArnLike', matchesPattern],
  ['Bool', (expected, actual) => expected.toLowerCase() === actual],
]);

function matchCondition({ Condition }: PolicyStatement, distributionArn: string): Match {
  const values = new Map([
    ['aws:sourcearn', distributionArn],
    ['aws:sourceaccount', distributionArn.split(':')[ACCOUNT_ARN_INDEX] ?? ''],
    ['aws:securetransport', 'true'],
  ]);
  return all(
    Object.entries((Condition ?? {}) as Record<string, object>).flatMap(([operator, tests]) => {
      const matches = OPERATORS.get(operator.replace(/IfExists$/, ''));
      return Object.entries(tests).map(([key, expected]): Match => {
        const actual = values.get(key.toLowerCase());
        if (!matches || actual === undefined) return 'maybe';
        return some(
          textsOf(expected).map((value) => {
            if (value.includes(VARIABLE_START)) return 'maybe';
            return matches(value, actual) ? 'yes' : 'no';
          }),
        );
      });
    }),
  );
}

export function checkBucketPolicy(
  policyText: string | undefined,
  { distributionArn, bucketName, originPath }: OriginRequests,
): BucketAccess {
  const { Statement } = JSON.parse(policyText ?? '{}') as { Statement?: unknown };
  const statements = [Statement ?? []].flat() as PolicyStatement[];
  const objectsArn = `arn:aws:s3:::${bucketName}${originPath}/`;
  const matchOf = (effect: 'Allow' | 'Deny') =>
    some(
      statements
        .filter((statement) => statement.Effect === effect)
        .map((statement) =>
          all([
            matchPrincipal(statement),
            matchAction(statement),
            matchResource(statement, objectsArn),
            matchCondition(statement, distributionArn),
          ]),
        ),
    );
  const [allowed, denied] = [matchOf('Allow'), matchOf('Deny')];
  if (denied === 'yes') return { access: 'denied', canGrant: false };
  if (allowed === 'no') return { access: 'missing', canGrant: true };
  if (allowed === 'yes' && denied === 'no') return { access: 'granted', canGrant: false };
  return { access: 'unclear', canGrant: allowed !== 'yes' };
}
