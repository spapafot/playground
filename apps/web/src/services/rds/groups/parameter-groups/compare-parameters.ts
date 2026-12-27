import type { Parameter } from '../groups-types';

export interface ComparedParameter {
  name: string;
  description: string | null;
  /** Null when the parameter has no value; undefined when the group does not have it. */
  first: string | null | undefined;
  second: string | null | undefined;
  isDifferent: boolean;
}

/** Every parameter of either group by name, with its value in both. */
export function compareParameters(
  first: readonly Parameter[],
  second: readonly Parameter[],
): ComparedParameter[] {
  const firstByName = new Map(first.map((parameter) => [parameter.name, parameter]));
  const secondByName = new Map(second.map((parameter) => [parameter.name, parameter]));
  const names = [...new Set([...firstByName.keys(), ...secondByName.keys()])];

  return names.map((name) => {
    const inFirst = firstByName.get(name);
    const inSecond = secondByName.get(name);
    return {
      name,
      description: inFirst?.description ?? inSecond?.description ?? null,
      first: inFirst?.value,
      second: inSecond?.value,
      isDifferent: inFirst?.value !== inSecond?.value,
    };
  });
}

export function matchesComparedParameter(
  parameter: ComparedParameter,
  filteringText: string,
): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [
    parameter.name,
    parameter.first ?? '',
    parameter.second ?? '',
    parameter.description ?? '',
  ].some((field) => field.toLowerCase().includes(searchText));
}
