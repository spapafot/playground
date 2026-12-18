import { useSearchParams } from 'react-router-dom';

import { QUALIFIER_SEARCH_PARAM } from './lambda-paths';

/** The version or alias a form page works on, from ?qualifier=; undefined for the function. */
export function useQualifierParam(): string | undefined {
  const [searchParams] = useSearchParams();
  return searchParams.get(QUALIFIER_SEARCH_PARAM) ?? undefined;
}
