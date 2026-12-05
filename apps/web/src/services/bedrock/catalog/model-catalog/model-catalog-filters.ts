import type { FoundationModel } from '../../bedrock-types';
import { compareModalities } from '../catalog-format';

/** The checkboxes of the catalog's Filters panel; an empty group does not filter. */
export interface CatalogFilters {
  providers: string[];
  inputModalities: string[];
  outputModalities: string[];
}

export interface FacetOption {
  value: string;
  count: number;
}

export interface CatalogFacets {
  providers: FacetOption[];
  inputModalities: FacetOption[];
  outputModalities: FacetOption[];
}

export const NO_FILTERS: CatalogFilters = {
  providers: [],
  inputModalities: [],
  outputModalities: [],
};

function countValues(
  values: readonly string[],
  compare: (first: string, second: string) => number,
): FacetOption[] {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()]
    .sort(([first], [second]) => compare(first, second))
    .map(([value, count]) => ({ value, count }));
}

/** The options of each filter group with the number of models that have it, over the catalog. */
export function buildFacets(models: readonly FoundationModel[]): CatalogFacets {
  return {
    providers: countValues(
      models.map((model) => model.providerName),
      (first, second) => first.localeCompare(second),
    ),
    inputModalities: countValues(
      models.flatMap((model) => model.inputModalities),
      compareModalities,
    ),
    outputModalities: countValues(
      models.flatMap((model) => model.outputModalities),
      compareModalities,
    ),
  };
}

function matchesAny(selected: readonly string[], values: readonly string[]): boolean {
  return selected.length === 0 || selected.some((value) => values.includes(value));
}

/** A model passes when it matches one checked option in every group that has one. */
export function applyFilters(
  models: readonly FoundationModel[],
  filters: CatalogFilters,
): FoundationModel[] {
  return models.filter(
    (model) =>
      matchesAny(filters.providers, [model.providerName]) &&
      matchesAny(filters.inputModalities, model.inputModalities) &&
      matchesAny(filters.outputModalities, model.outputModalities),
  );
}

export function hasFilters(filters: CatalogFilters): boolean {
  return (
    filters.providers.length + filters.inputModalities.length + filters.outputModalities.length > 0
  );
}

/** "Find models" matches the name, the id or the provider, ignoring case. */
export function matchesModelText(model: FoundationModel, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  if (!searchText) return true;
  return [model.modelName, model.modelId, model.providerName].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}
