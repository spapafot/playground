import type {
  PropertyFilterProperty,
  PropertyFilterQuery,
} from '@cloudscape-design/collection-hooks';

const EMPTY_QUERY: PropertyFilterQuery = { tokens: [], operation: 'and' };

/**
 * Presets a list's property filter from its URL, as the console's `#Instances:instanceState=running`
 * does: each query parameter named like a filtering property becomes a "property = value" token.
 * Not specific to instances, so any EC2 list can link to a filtered view the same way.
 */
export function filterQueryFromSearchParams(
  searchParams: URLSearchParams,
  filteringProperties: readonly PropertyFilterProperty[],
): PropertyFilterQuery {
  const keys = new Set(filteringProperties.map((property) => property.key));
  const tokens = [...searchParams.entries()]
    .filter(([key, value]) => keys.has(key) && value !== '')
    .map(([propertyKey, value]) => ({ propertyKey, operator: '=', value }));
  return tokens.length > 0 ? { tokens, operation: 'and' } : EMPTY_QUERY;
}

/** A list path with its filter preset, for example the Instances list of running instances. */
export function filteredListPath(path: string, filters: Readonly<Record<string, string>>): string {
  const search = new URLSearchParams(filters).toString();
  return search ? `${path}?${search}` : path;
}
