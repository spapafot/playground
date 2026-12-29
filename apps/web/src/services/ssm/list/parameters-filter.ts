import type { PropertyFilterProps } from '@cloudscape-design/components/property-filter';

import { FILTERABLE_DATA_TYPES } from '../data-types';
import {
  PARAMETER_TIERS,
  PARAMETER_TYPES,
  type ParameterFilter,
  type ParameterSummary,
} from '../ssm-types';

const CONTAINS = ':';
const EQUALS = '=';
const BEGINS_WITH = '^';

type FilterOption = NonNullable<ParameterFilter['option']>;
const OPTION_OF_OPERATOR: Readonly<Record<string, FilterOption>> = {
  [CONTAINS]: 'Contains',
  [EQUALS]: 'Equals',
  [BEGINS_WITH]: 'BeginsWith',
};

/** In the order of the console, with the operators that Parameter Store has for each. */
export const FILTERING_PROPERTIES: PropertyFilterProps.FilteringProperty[] = [
  {
    key: 'Name',
    propertyLabel: 'Name',
    groupValuesLabel: 'Name values',
    operators: [CONTAINS, BEGINS_WITH, EQUALS],
  },
  { key: 'Tier', propertyLabel: 'Tier', groupValuesLabel: 'Tier values', operators: [EQUALS] },
  {
    key: 'OneLevel',
    propertyLabel: 'Path (one-level)',
    groupValuesLabel: 'Path (one-level) values',
    operators: [EQUALS],
  },
  {
    key: 'Recursive',
    propertyLabel: 'Path (recursive)',
    groupValuesLabel: 'Path (recursive) values',
    operators: [EQUALS],
  },
  { key: 'Type', propertyLabel: 'Type', groupValuesLabel: 'Type values', operators: [EQUALS] },
  {
    key: 'TagKey',
    propertyLabel: 'Tag key',
    groupValuesLabel: 'Tag key values',
    operators: [EQUALS],
  },
  {
    key: 'KeyId',
    propertyLabel: 'KeyID',
    groupValuesLabel: 'KeyID values',
    operators: [EQUALS, BEGINS_WITH],
  },
  {
    key: 'DataType',
    propertyLabel: 'Data type',
    groupValuesLabel: 'Data type values',
    operators: [EQUALS],
  },
];

/** Typed text without a property looks through the names. */
export const FREE_TEXT_FILTERING: PropertyFilterProps.FreeTextFiltering = {
  operators: [CONTAINS],
  defaultOperator: CONTAINS,
};

export const EMPTY_QUERY: PropertyFilterProps.Query = { tokens: [], operation: 'and' };

function toFilter({ propertyKey, operator, value }: PropertyFilterProps.Token): ParameterFilter {
  const text = String(value).trim();
  switch (propertyKey) {
    case 'TagKey':
      return { key: `tag:${text}` };
    case 'OneLevel':
    case 'Recursive':
      // Every path starts with a slash, so the user can leave it out
      return {
        key: 'Path',
        option: propertyKey,
        values: [text.startsWith('/') ? text : `/${text}`],
      };
    default:
      return {
        key: propertyKey ?? 'Name',
        option: OPTION_OF_OPERATOR[operator] ?? 'Contains',
        values: [text],
      };
  }
}

export function toFilters(query: PropertyFilterProps.Query): ParameterFilter[] {
  return query.tokens.filter((token) => String(token.value).trim() !== '').map(toFilter);
}

/** The folders of the names: "/app/prod/url" is in "/app/" and in "/app/prod/". */
export function parameterFolders(names: readonly string[]): string[] {
  const folders = new Set<string>();
  for (const name of names) {
    for (let end = name.indexOf('/', 1); end > 0; end = name.indexOf('/', end + 1)) {
      folders.add(name.slice(0, end + 1));
    }
  }
  return [...folders].sort((left, right) => left.localeCompare(right));
}

/** What the filter suggests: every fixed value, and the rest from the parameters. */
export function toFilteringOptions(
  parameters: readonly ParameterSummary[],
): PropertyFilterProps.FilteringOption[] {
  const names = parameters.map((parameter) => parameter.name);
  const folders = parameterFolders(names);
  const keyIds = new Set(parameters.flatMap(({ keyId }) => keyId ?? []));
  const optionsOf = (propertyKey: string, values: Iterable<string>) =>
    [...values].map((value) => ({ propertyKey, value }));
  return [
    ...optionsOf('Name', names),
    ...optionsOf('Tier', PARAMETER_TIERS),
    ...optionsOf('OneLevel', folders),
    ...optionsOf('Recursive', folders),
    ...optionsOf('Type', PARAMETER_TYPES),
    ...optionsOf('KeyId', keyIds),
    ...optionsOf('DataType', FILTERABLE_DATA_TYPES),
  ];
}
