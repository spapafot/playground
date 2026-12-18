import { useSearchParams } from 'react-router-dom';

import { QUALIFIER_SEARCH_PARAM } from './lambda-paths';

/** "<name>:<qualifier>" for a version or alias, as flashes name them; the name alone otherwise. */
export function qualifiedFunctionName(functionName: string, qualifier: string | undefined): string {
  return qualifier ? `${functionName}:${qualifier}` : functionName;
}

/** The version or alias a form page works on, from ?qualifier=; undefined for the function. */
export function useQualifierParam(): string | undefined {
  const [searchParams] = useSearchParams();
  return searchParams.get(QUALIFIER_SEARCH_PARAM) ?? undefined;
}
