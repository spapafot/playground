import type { WafJson } from '../waf-types';
import { groupIn, onlyMember, textIn, textsIn } from './json-members';
import {
  buildTransformations,
  NO_TRANSFORMATION,
  parseTransformations,
  type TransformationDraft,
} from './text-transformations';

/** The request components, by their name in the API. */
export type ComponentKind =
  | 'SingleHeader'
  | 'Headers'
  | 'Cookies'
  | 'SingleQueryArgument'
  | 'AllQueryArguments'
  | 'UriPath'
  | 'QueryString'
  | 'Body'
  | 'JsonBody'
  | 'Method'
  | 'JA3Fingerprint'
  | 'JA4Fingerprint'
  | 'HeaderOrder'
  | 'UriFragment';

export type InspectKind = 'geo' | 'ip' | 'asn' | 'label' | ComponentKind;

export type StringMatch = 'EXACTLY' | 'STARTS_WITH' | 'ENDS_WITH' | 'CONTAINS' | 'CONTAINS_WORD';
export type SizeMatch = 'EQ' | 'NE' | 'LE' | 'LT' | 'GE' | 'GT';
export type MatchKind = StringMatch | SizeMatch | 'REGEX_SET' | 'REGEX' | 'SQLI' | 'XSS';

const STRING_MATCHES: readonly string[] = [
  'EXACTLY',
  'STARTS_WITH',
  'ENDS_WITH',
  'CONTAINS',
  'CONTAINS_WORD',
] satisfies StringMatch[];
const SIZE_MATCHES: readonly string[] = ['EQ', 'NE', 'LE', 'LT', 'GE', 'GT'] satisfies SizeMatch[];

export const isStringMatch = (match: MatchKind): match is StringMatch =>
  STRING_MATCHES.includes(match);
export const isSizeMatch = (match: MatchKind): match is SizeMatch => SIZE_MATCHES.includes(match);

/**
 * The fields of one statement. Those that its kind doesn't have keep what was typed, in case the
 * user goes back to the other kind. An empty text is a setting that the rule leaves to WAF.
 */
export interface StatementDraft {
  isNegated: boolean;
  inspect: InspectKind;

  countries: string[];
  ipSetArn: string;
  /** Autonomous system numbers, separated by commas. */
  asns: string;
  labelScope: string;
  labelKey: string;

  /** Where the address of the client is taken from: the request or a header. */
  isAddressInHeader: boolean;
  addressHeader: string;
  addressFallback: string;
  addressPosition: string;

  /** The name of the one header or query argument. */
  componentName: string;
  /** Which headers, cookies or JSON elements: "All", "Included" or "Excluded". */
  pattern: string;
  patternNames: string[];
  patternScope: string;
  oversizeHandling: string;
  invalidJsonFallback: string;
  componentFallback: string;

  match: MatchKind;
  matchText: string;
  regexSetArn: string;
  size: string;
  sensitivity: string;
  transformations: TransformationDraft[];
}

export const NEW_STATEMENT: Readonly<StatementDraft> = {
  isNegated: false,
  inspect: 'geo',
  countries: [],
  ipSetArn: '',
  asns: '',
  labelScope: 'LABEL',
  labelKey: '',
  isAddressInHeader: false,
  addressHeader: 'X-Forwarded-For',
  addressFallback: 'MATCH',
  addressPosition: 'FIRST',
  componentName: '',
  pattern: 'All',
  patternNames: [],
  patternScope: 'ALL',
  oversizeHandling: 'CONTINUE',
  invalidJsonFallback: '',
  componentFallback: 'MATCH',
  match: 'EXACTLY',
  matchText: '',
  regexSetArn: '',
  size: '',
  sensitivity: '',
  transformations: [...NO_TRANSFORMATION],
};

/** A member that is left out when its text is empty. */
const optional = (name: string, text: string): WafJson => (text ? { [name]: text } : {});

const FORWARDED_IP_CONFIG = 'ForwardedIPConfig';
const IP_SET_FORWARDED_IP_CONFIG = 'IPSetForwardedIPConfig';

function parseAddressSource(content: WafJson, configName: string): Partial<StatementDraft> {
  if (content[configName] === undefined) return { isAddressInHeader: false };
  const config = groupIn(content, configName);
  return {
    isAddressInHeader: true,
    addressHeader: textIn(config, 'HeaderName'),
    addressFallback: textIn(config, 'FallbackBehavior'),
    addressPosition: textIn(config, 'Position') || NEW_STATEMENT.addressPosition,
  };
}

function buildAddressSource(draft: StatementDraft, configName: string): WafJson {
  if (!draft.isAddressInHeader) return {};
  return {
    [configName]: {
      HeaderName: draft.addressHeader.trim(),
      FallbackBehavior: draft.addressFallback,
      ...(configName === IP_SET_FORWARDED_IP_CONFIG && { Position: draft.addressPosition }),
    },
  };
}

type NamePatternKind = 'Headers' | 'Cookies';

/** "IncludedHeaders" or "ExcludedCookies", for example. */
const patternMember = (pattern: string, kind: NamePatternKind) => `${pattern}${kind}`;

function parseNamePattern(kind: NamePatternKind, content: WafJson): Partial<StatementDraft> {
  const pattern = groupIn(content, 'MatchPattern');
  const [included, excluded] = ['Included', 'Excluded'].map((name) => patternMember(name, kind));
  const names = {
    patternScope: textIn(content, 'MatchScope'),
    oversizeHandling: textIn(content, 'OversizeHandling'),
  };
  if (included && pattern[included] !== undefined) {
    return { ...names, pattern: 'Included', patternNames: textsIn(pattern, included) };
  }
  if (excluded && pattern[excluded] !== undefined) {
    return { ...names, pattern: 'Excluded', patternNames: textsIn(pattern, excluded) };
  }
  return { ...names, pattern: 'All' };
}

function parseComponent(fieldToMatch: WafJson): Partial<StatementDraft> | null {
  const member = onlyMember(fieldToMatch);
  if (!member) return null;
  const [kind, content] = member;
  switch (kind) {
    case 'SingleHeader':
    case 'SingleQueryArgument':
      return { inspect: kind, componentName: textIn(content, 'Name') };
    case 'AllQueryArguments':
    case 'UriPath':
    case 'QueryString':
    case 'Method':
      return { inspect: kind };
    case 'Headers':
    case 'Cookies':
      return { inspect: kind, ...parseNamePattern(kind, content) };
    case 'Body':
    case 'HeaderOrder':
      return { inspect: kind, oversizeHandling: textIn(content, 'OversizeHandling') };
    case 'JA3Fingerprint':
    case 'JA4Fingerprint':
    case 'UriFragment':
      return { inspect: kind, componentFallback: textIn(content, 'FallbackBehavior') };
    case 'JsonBody': {
      const pattern = groupIn(content, 'MatchPattern');
      const paths = pattern.IncludedPaths;
      return {
        inspect: kind,
        pattern: paths === undefined ? 'All' : 'Included',
        patternNames: textsIn(pattern, 'IncludedPaths'),
        patternScope: textIn(content, 'MatchScope'),
        invalidJsonFallback: textIn(content, 'InvalidFallbackBehavior'),
        oversizeHandling: textIn(content, 'OversizeHandling'),
      };
    }
    default:
      return null;
  }
}

const trimmed = (texts: readonly string[]) => texts.map((text) => text.trim()).filter(Boolean);

function buildComponent(kind: ComponentKind, draft: StatementDraft): WafJson {
  const oversize = optional('OversizeHandling', draft.oversizeHandling);
  switch (kind) {
    case 'SingleHeader':
    case 'SingleQueryArgument':
      return { Name: draft.componentName.trim() };
    case 'Headers':
    case 'Cookies':
      return {
        MatchPattern:
          draft.pattern === 'All'
            ? { All: {} }
            : { [patternMember(draft.pattern, kind)]: trimmed(draft.patternNames) },
        MatchScope: draft.patternScope,
        ...oversize,
      };
    case 'JsonBody':
      return {
        MatchPattern:
          draft.pattern === 'All' ? { All: {} } : { IncludedPaths: trimmed(draft.patternNames) },
        MatchScope: draft.patternScope,
        ...optional('InvalidFallbackBehavior', draft.invalidJsonFallback),
        ...oversize,
      };
    case 'Body':
    case 'HeaderOrder':
      return oversize;
    case 'JA3Fingerprint':
    case 'JA4Fingerprint':
    case 'UriFragment':
      return optional('FallbackBehavior', draft.componentFallback);
    default:
      return {};
  }
}

function parseMatch(type: string, content: WafJson): Partial<StatementDraft> | null {
  switch (type) {
    case 'ByteMatchStatement':
      return {
        match: textIn(content, 'PositionalConstraint') as MatchKind,
        matchText: textIn(content, 'SearchString'),
      };
    case 'RegexPatternSetReferenceStatement':
      return { match: 'REGEX_SET', regexSetArn: textIn(content, 'ARN') };
    case 'RegexMatchStatement':
      return { match: 'REGEX', matchText: textIn(content, 'RegexString') };
    case 'SizeConstraintStatement':
      return {
        match: textIn(content, 'ComparisonOperator') as MatchKind,
        size: textIn(content, 'Size'),
      };
    case 'SqliMatchStatement':
      return { match: 'SQLI', sensitivity: textIn(content, 'SensitivityLevel') };
    case 'XssMatchStatement':
      return { match: 'XSS' };
    default:
      return null;
  }
}

function buildMatch(draft: StatementDraft): [type: string, members: WafJson] {
  const { match } = draft;
  if (match === 'REGEX_SET') {
    return ['RegexPatternSetReferenceStatement', { ARN: draft.regexSetArn }];
  }
  if (match === 'REGEX') return ['RegexMatchStatement', { RegexString: draft.matchText }];
  if (match === 'XSS') return ['XssMatchStatement', {}];
  if (match === 'SQLI') {
    return ['SqliMatchStatement', optional('SensitivityLevel', draft.sensitivity)];
  }
  if (isSizeMatch(match)) {
    return ['SizeConstraintStatement', { ComparisonOperator: match, Size: Number(draft.size) }];
  }
  return ['ByteMatchStatement', { PositionalConstraint: match, SearchString: draft.matchText }];
}

function parseContent(type: string, content: WafJson): Partial<StatementDraft> | null {
  switch (type) {
    case 'GeoMatchStatement':
      return {
        inspect: 'geo',
        countries: textsIn(content, 'CountryCodes'),
        ...parseAddressSource(content, FORWARDED_IP_CONFIG),
      };
    case 'IPSetReferenceStatement':
      return {
        inspect: 'ip',
        ipSetArn: textIn(content, 'ARN'),
        ...parseAddressSource(content, IP_SET_FORWARDED_IP_CONFIG),
      };
    case 'AsnMatchStatement':
      return {
        inspect: 'asn',
        asns: textsIn(content, 'AsnList').join(', '),
        ...parseAddressSource(content, FORWARDED_IP_CONFIG),
      };
    case 'LabelMatchStatement':
      return {
        inspect: 'label',
        labelScope: textIn(content, 'Scope'),
        labelKey: textIn(content, 'Key'),
      };
    default: {
      const component = parseComponent(groupIn(content, 'FieldToMatch'));
      const match = parseMatch(type, content);
      return (
        component &&
        match && { ...component, ...match, transformations: parseTransformations(content) }
      );
    }
  }
}

/**
 * The fields for a statement of a rule, without the NOT around it. Null for a kind that has no
 * fields. A member without a field is lost here: compare the result of `buildStatement` with the
 * statement before the fields are used.
 */
export function parseStatement(statement: WafJson): StatementDraft | null {
  const member = onlyMember(statement);
  const fields = member && parseContent(...member);
  return fields && { ...NEW_STATEMENT, ...fields };
}

export function parseAsns(text: string): number[] {
  return text
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
}

/** The statement as WAF stores it, without the NOT around it. */
export function buildStatement(draft: StatementDraft): WafJson {
  const { inspect } = draft;
  switch (inspect) {
    case 'geo':
      return {
        GeoMatchStatement: {
          CountryCodes: draft.countries,
          ...buildAddressSource(draft, FORWARDED_IP_CONFIG),
        },
      };
    case 'ip':
      return {
        IPSetReferenceStatement: {
          ARN: draft.ipSetArn,
          ...buildAddressSource(draft, IP_SET_FORWARDED_IP_CONFIG),
        },
      };
    case 'asn':
      return {
        AsnMatchStatement: {
          AsnList: parseAsns(draft.asns),
          ...buildAddressSource(draft, FORWARDED_IP_CONFIG),
        },
      };
    case 'label':
      return { LabelMatchStatement: { Scope: draft.labelScope, Key: draft.labelKey.trim() } };
    default: {
      const [type, members] = buildMatch(draft);
      return {
        [type]: {
          ...members,
          FieldToMatch: { [inspect]: buildComponent(inspect, draft) },
          TextTransformations: buildTransformations(draft.transformations),
        },
      };
    }
  }
}

export interface StatementErrors {
  countries?: string;
  ipSetArn?: string;
  asns?: string;
  labelKey?: string;
  addressHeader?: string;
  componentName?: string;
  patternNames?: string;
  matchText?: string;
  regexSetArn?: string;
  size?: string;
}

const ASN_MAX = 4_294_967_295;
const SIZE_MAX = 21_474_836_480;
const MATCH_TEXT_LENGTH_MAX = 200;
const REGEX_LENGTH_MAX = 512;
const LABEL_KEY_PATTERN = /^[\w:-]+$/;
const HEADER_NAME_PATTERN = /^[\w-]+$/;
const JSON_PATH_PATTERN = /^(\/([^~]|~[01])*)?$/;

const usesAddressSource = (inspect: InspectKind) => ['geo', 'ip', 'asn'].includes(inspect);

function findRegexError(regex: string): string | undefined {
  if (!regex) return 'Enter a regular expression.';
  return regex.length > REGEX_LENGTH_MAX
    ? `The regular expression can have up to ${REGEX_LENGTH_MAX} characters.`
    : undefined;
}

function findPatternError({ inspect, pattern, patternNames }: StatementDraft): string | undefined {
  if (!['Headers', 'Cookies', 'JsonBody'].includes(inspect) || pattern === 'All') return undefined;
  const names = trimmed(patternNames);
  if (names.length === 0) {
    return inspect === 'JsonBody' ? 'Add at least one element.' : 'Add at least one name.';
  }
  return inspect === 'JsonBody' && !names.every((name) => JSON_PATH_PATTERN.test(name))
    ? 'Enter each element as a JSON pointer, such as /user/name.'
    : undefined;
}

function findMatchErrors(draft: StatementDraft): StatementErrors {
  const { match, matchText, regexSetArn, size } = draft;
  if (match === 'REGEX_SET') {
    return { regexSetArn: regexSetArn ? undefined : 'Choose a regex pattern set.' };
  }
  if (match === 'REGEX') return { matchText: findRegexError(matchText) };
  if (isStringMatch(match)) {
    const byteLength = new TextEncoder().encode(matchText).length;
    if (!matchText) return { matchText: 'Enter the string to match.' };
    return {
      matchText:
        byteLength > MATCH_TEXT_LENGTH_MAX
          ? `The string can have up to ${MATCH_TEXT_LENGTH_MAX} bytes.`
          : undefined,
    };
  }
  if (!isSizeMatch(match)) return {};
  const bytes = Number(size);
  const isSize = size.trim() !== '' && Number.isInteger(bytes) && bytes >= 0 && bytes <= SIZE_MAX;
  return { size: isSize ? undefined : 'Enter a whole number of bytes.' };
}

/** What has to be corrected before the statement is sent, by field. */
export function findStatementErrors(draft: StatementDraft): StatementErrors {
  const { inspect } = draft;
  const addressErrors: StatementErrors =
    usesAddressSource(inspect) &&
    draft.isAddressInHeader &&
    !HEADER_NAME_PATTERN.test(draft.addressHeader.trim())
      ? { addressHeader: 'Enter the name of a header, such as X-Forwarded-For.' }
      : {};
  if (inspect === 'geo') {
    const countries = draft.countries.length > 0 ? undefined : 'Choose at least one country.';
    return { ...addressErrors, countries };
  }
  if (inspect === 'ip') {
    return { ...addressErrors, ipSetArn: draft.ipSetArn ? undefined : 'Choose an IP set.' };
  }
  if (inspect === 'asn') {
    const asns = parseAsns(draft.asns);
    const areNumbers = asns.every((asn) => Number.isInteger(asn) && asn >= 0 && asn <= ASN_MAX);
    const isValid = asns.length > 0 && asns.length <= 100 && areNumbers;
    return {
      ...addressErrors,
      asns: isValid ? undefined : 'Enter 1 to 100 numbers separated by commas, such as 64496.',
    };
  }
  if (inspect === 'label') {
    const isValid = LABEL_KEY_PATTERN.test(draft.labelKey.trim());
    return {
      labelKey: isValid
        ? undefined
        : 'Enter a label with letters, digits, hyphens, underscores and colons.',
    };
  }
  const needsName = inspect === 'SingleHeader' || inspect === 'SingleQueryArgument';
  return {
    ...findMatchErrors(draft),
    componentName: needsName && !draft.componentName.trim() ? 'Enter a name.' : undefined,
    patternNames: findPatternError(draft),
  };
}

export function hasStatementErrors(errors: StatementErrors): boolean {
  return Object.values(errors).some(Boolean);
}
