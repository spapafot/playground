import type { Parameter } from '@aws-sdk/client-cloudformation';
import { entriesOf, parseJson } from './template-text.js';

/** What CloudFormation shows instead of the value of a parameter with NoEcho. */
export const MASKED_VALUE = '****';

const PROPERTIES = 'Properties';
const INTRINSIC_FUNCTION_KEY = /^(?:Fn::|Ref$)/;
/**
 * Secret properties that take no part in the ID and the ARN of their resource, so that both stay
 * readable. For any other type or property nobody can tell, and then both count as secret too.
 */
const CONTENT_PROPERTIES: Readonly<Record<string, readonly string[]>> = {
  'AWS::CloudFormation::Stack': ['Parameters'],
  'AWS::ECS::TaskDefinition': ['ContainerDefinitions'],
  'AWS::Lambda::Function': ['Environment'],
  'AWS::RDS::DBCluster': ['MasterUserPassword'],
  'AWS::RDS::DBInstance': ['MasterUserPassword'],
  'AWS::SSM::Parameter': ['Value'],
  'AWS::SecretsManager::Secret': ['SecretString'],
};

/**
 * The attributes of a resource that hold a hidden value, as paths such as "/Properties/Password"
 * or "/Properties". "all" when the template cannot be read well enough.
 */
export type SecretAttributes = ReadonlySet<string> | 'all';

/** The secret attributes of each resource by its logical ID. "all" for every resource. */
export type SecretResources = ReadonlyMap<string, SecretAttributes> | 'all';

const NONE: SecretAttributes = new Set<string>();

/** The parameters whose values CloudFormation hides. */
export function maskedParameterKeys(parameters: readonly Parameter[] | undefined): string[] {
  return (parameters ?? [])
    .filter(({ ParameterValue }) => ParameterValue === MASKED_VALUE)
    .map(({ ParameterKey = '' }) => ParameterKey);
}

/** The names in a template that stand for a hidden value, by the way that a template uses them. */
interface SecretNames {
  parameterKeys: readonly string[];
  /** Conditions that compare a hidden value, which their result tells about. */
  conditions: readonly string[];
  /** Resources of which every attribute can hold the value. */
  resources: readonly string[];
  /** Resources with a readable ID and ARN. */
  contentResources: readonly string[];
}

// YAML allows spaces and comments between the parts of a reference
const GAP = String.raw`(?:\s|#[^\r\n]*(?![^\r\n]))*`;
const QUOTE = `["']?`;
const LIST_START = String.raw`(?:\[|-)?${GAP}`;

/** The start of a function in each of its forms: "Fn::GetAtt":, Fn::GetAtt: and !GetAtt. */
function functionStart(name: string): string {
  return String.raw`(?:\b(?:Fn::)?${name}["']?${GAP}:|!${name})${GAP}`;
}

function oneOf(names: readonly string[]): string {
  const escaped = names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`));
  return String.raw`(?:${escaped.join('|')})(?!\w)`;
}

/**
 * Finds every use of a hidden value in the text of a template. A reference whose name is the
 * result of a function can mean any resource, so it counts as one.
 */
function toReferencePattern(names: SecretNames): RegExp {
  const identified = [...names.parameterKeys, ...names.resources];
  const patterns = [
    functionStart('Ref') + QUOTE + oneOf(identified),
    String.raw`\$\{\s*${oneOf(identified)}\s*\}`,
    functionStart('(?:Ref|GetAtt)') +
      LIST_START +
      String.raw`(?:!|\{|["']?(?:Ref|Fn::\w+)["']?\s*:)`,
  ];
  if (names.conditions.length > 0) {
    patterns.push(functionStart('(?:If|Condition)') + LIST_START + QUOTE + oneOf(names.conditions));
  }
  if (names.resources.length > 0) {
    const resource = oneOf(names.resources);
    patterns.push(
      functionStart('GetAtt') + LIST_START + QUOTE + resource,
      String.raw`\$\{\s*${resource}\s*\.`,
    );
  }
  if (names.contentResources.length > 0) {
    const resource = oneOf(names.contentResources);
    const arn = String.raw`${GAP}[.,-]${GAP}${QUOTE}Arn(?!\w)`;
    patterns.push(
      functionStart('GetAtt') + LIST_START + QUOTE + resource + `(?!${QUOTE}${arn})`,
      String.raw`\$\{\s*${resource}\s*\.(?!Arn\s*\})`,
    );
  }
  return new RegExp(patterns.join('|'));
}

function findSecretAttributes(resource: string, reference: RegExp): SecretAttributes {
  if (!reference.test(resource)) return NONE;
  const attributes = entriesOf(resource);
  if (!attributes) return 'all';

  const paths = new Set<string>();
  for (const [attribute, text] of attributes) {
    if (!reference.test(text)) continue;
    // CloudFormation answers the properties that a function above them results in
    if (INTRINSIC_FUNCTION_KEY.test(attribute)) return 'all';
    const properties = attribute === PROPERTIES ? entriesOf(text) : null;
    const secretProperties = [...(properties ?? [])]
      .filter(([, propertyText]) => reference.test(propertyText))
      .map(([property]) => property);
    if (!properties || secretProperties.some((name) => INTRINSIC_FUNCTION_KEY.test(name))) {
      paths.add(`/${attribute}`);
      continue;
    }
    for (const property of secretProperties) paths.add(`/${PROPERTIES}/${property}`);
  }
  return paths;
}

function hasReadableId(resource: string, secrets: SecretAttributes): boolean {
  if (secrets === 'all') return false;
  const type =
    entriesOf(resource)
      ?.get('Type')
      ?.replace(/["'\s]/g, '') ?? '';
  const contentPaths = CONTENT_PROPERTIES[type]?.map((property) => `/${PROPERTIES}/${property}`);
  return [...secrets].every((path) => contentPaths?.includes(path));
}

/**
 * Finds where the values of the NoEcho parameters go. CloudFormation answers the property values
 * of change sets and drift results in clear text, so Playground masks them itself. A value can
 * travel through resources: when one property holds it, every property that reads the resource
 * holds it too. So the search goes on until it finds nothing new.
 */
export function findSecretResources(
  template: string,
  parameterKeys: readonly string[],
): SecretResources {
  if (parameterKeys.length === 0) return new Map();
  let names: SecretNames = {
    parameterKeys,
    conditions: [],
    resources: [],
    contentResources: [],
  };
  let reference = toReferencePattern(names);
  if (!reference.test(template)) return new Map();
  const sections = entriesOf(template);
  const resources = entriesOf(sections?.get('Resources') ?? '');
  const conditions = entriesOf(sections?.get('Conditions') ?? '');
  if (!resources || resources.size === 0 || !conditions) return 'all';

  for (;;) {
    const current = reference;
    const secrets = new Map(
      [...resources]
        .map(([id, text]) => [id, findSecretAttributes(text, current)] as const)
        .filter(([, attributes]) => attributes === 'all' || attributes.size > 0),
    );
    const isReadable = ([id, attributes]: readonly [string, SecretAttributes]) =>
      hasReadableId(resources.get(id) ?? '', attributes);
    names = {
      parameterKeys,
      conditions: [...conditions].filter(([, text]) => current.test(text)).map(([name]) => name),
      resources: [...secrets].filter((entry) => !isReadable(entry)).map(([id]) => id),
      contentResources: [...secrets].filter(isReadable).map(([id]) => id),
    };
    reference = toReferencePattern(names);
    if (reference.source === current.source) return secrets;
  }
}

export function secretAttributesOf(resources: SecretResources, logicalId: string) {
  return resources === 'all' ? resources : (resources.get(logicalId) ?? NONE);
}

export function joinSecretAttributes(...parts: SecretAttributes[]): SecretAttributes {
  if (parts.includes('all')) return 'all';
  return new Set(parts.flatMap((part) => [...part]));
}

/** `path` can go deeper than the attribute, for example "/Properties/Environment/Variables/KEY". */
export function isSecretPath(path: string, secrets: SecretAttributes): boolean {
  if (secrets === 'all') return true;
  return [...secrets].some((secret) => path === secret || path.startsWith(`${secret}/`));
}

function maskEntries(entries: unknown, isMasked: (key: string) => boolean): unknown {
  if (typeof entries !== 'object' || entries === null) return MASKED_VALUE;
  return Object.fromEntries(
    Object.entries(entries).map(([key, value]) => [key, isMasked(key) ? MASKED_VALUE : value]),
  );
}

/** Masks the JSON text of a resource, such as {"Properties":{"Password":"..."}}. */
export function maskResource(
  resource: string | undefined,
  secrets: SecretAttributes,
): string | undefined {
  if (resource === undefined || (secrets !== 'all' && secrets.size === 0)) return resource;
  const attributes = parseJson(resource);
  if (typeof attributes !== 'object' || attributes === null) return MASKED_VALUE;
  return JSON.stringify(
    Object.fromEntries(
      Object.entries(attributes).map(([attribute, value]) => {
        if (attribute === PROPERTIES) {
          return [
            attribute,
            maskEntries(value, (key) => isSecretPath(`/${PROPERTIES}/${key}`, secrets)),
          ];
        }
        return [attribute, isSecretPath(`/${attribute}`, secrets) ? MASKED_VALUE : value];
      }),
    ),
  );
}
