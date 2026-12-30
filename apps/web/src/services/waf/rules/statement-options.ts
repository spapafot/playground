import type { SelectProps } from '@cloudscape-design/components/select';

import type { InspectKind, MatchKind } from './statement-draft';

/** The entries of the select "Inspect", in the order of the console. */
const INSPECT_LABELS: readonly [kind: InspectKind, label: string][] = [
  ['geo', 'Originates from a country in'],
  ['ip', 'Originates from an IP address in'],
  ['asn', 'Originates from an ASN in'],
  ['label', 'Has a label'],
];
const COMPONENT_LABELS: readonly [kind: InspectKind, label: string][] = [
  ['SingleHeader', 'Single header'],
  ['Headers', 'All headers'],
  ['Cookies', 'Cookies'],
  ['SingleQueryArgument', 'Single query parameter'],
  ['AllQueryArguments', 'All query parameter'],
  ['UriPath', 'URI path'],
  ['QueryString', 'Query string'],
  ['Body', 'Body'],
  ['JsonBody', 'JSON body'],
  ['Method', 'HTTP method'],
  ['JA3Fingerprint', 'JA3 fingerprint'],
  ['JA4Fingerprint', 'JA4 fingerprint'],
  ['HeaderOrder', 'Header order'],
  ['UriFragment', 'URI fragment'],
];

const toOptions = (labels: readonly [string, string][]): SelectProps.Option[] =>
  labels.map(([value, label]) => ({ value, label }));

export const INSPECT_OPTIONS: SelectProps.Options = [
  ...toOptions(INSPECT_LABELS),
  { label: 'Request components', options: toOptions(COMPONENT_LABELS) },
];

const MATCH_GROUPS: readonly { label: string; matches: [kind: MatchKind, label: string][] }[] = [
  {
    label: 'String match condition',
    matches: [
      ['EXACTLY', 'Exactly matches string'],
      ['STARTS_WITH', 'Starts with string'],
      ['ENDS_WITH', 'Ends with string'],
      ['CONTAINS', 'Contains string'],
      ['CONTAINS_WORD', 'Contains word'],
      ['REGEX_SET', 'Matches pattern from regex pattern set'],
      ['REGEX', 'Matches regular expression'],
    ],
  },
  {
    label: 'Size match condition',
    matches: [
      ['EQ', 'Size equals'],
      ['NE', 'Size not equal to'],
      ['LE', 'Size less than or equal to'],
      ['LT', 'Size less than'],
      ['GE', 'Size greater than or equal to'],
      ['GT', 'Size greater than'],
    ],
  },
  {
    label: 'Attack match condition',
    matches: [
      ['SQLI', 'Contains SQL injection attacks'],
      ['XSS', 'Contains XSS injection attacks'],
    ],
  },
];

export const MATCH_OPTIONS: SelectProps.Options = MATCH_GROUPS.map(({ label, matches }) => ({
  label,
  options: toOptions(matches),
}));

export const PATTERN_SCOPE_OPTIONS: SelectProps.Option[] = [
  { value: 'ALL', label: 'All', description: 'Keys and values' },
  { value: 'KEY', label: 'Keys' },
  { value: 'VALUE', label: 'Values' },
];

const NOT_SET: SelectProps.Option = { value: '', label: 'Not set' };

export const OVERSIZE_OPTIONS: SelectProps.Option[] = [
  {
    value: 'CONTINUE',
    label: 'Continue',
    description: 'Inspect the part that is within the size limit.',
  },
  { value: 'MATCH', label: 'Match', description: 'Treat the request as matching the statement.' },
  {
    value: 'NO_MATCH',
    label: 'No match',
    description: 'Treat the request as not matching the statement.',
  },
];
/** WAF takes a body without this setting, and then continues. */
export const BODY_OVERSIZE_OPTIONS: SelectProps.Option[] = [...OVERSIZE_OPTIONS, NOT_SET];

export const FALLBACK_OPTIONS: SelectProps.Option[] = [
  { value: 'MATCH', label: 'Match' },
  { value: 'NO_MATCH', label: 'No match' },
];
export const OPTIONAL_FALLBACK_OPTIONS: SelectProps.Option[] = [...FALLBACK_OPTIONS, NOT_SET];

export const INVALID_JSON_OPTIONS: SelectProps.Option[] = [
  { value: 'EVALUATE_AS_STRING', label: 'Evaluate as plain text' },
  ...OPTIONAL_FALLBACK_OPTIONS,
];

export const POSITION_OPTIONS: SelectProps.Option[] = [
  { value: 'FIRST', label: 'First IP address' },
  { value: 'LAST', label: 'Last IP address' },
  { value: 'ANY', label: 'Any IP address' },
];

export const SENSITIVITY_OPTIONS: SelectProps.Option[] = [
  { value: 'LOW', label: 'Low' },
  { value: 'HIGH', label: 'High' },
  NOT_SET,
];

export const LABEL_SCOPE_ITEMS = [
  { value: 'LABEL', label: 'Label' },
  { value: 'NAMESPACE', label: 'Namespace' },
];
