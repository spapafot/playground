import type { UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ResourceGuard, type ResourceGuardProps } from './ResourceGuard';
import { useFormQuery } from './use-form-query';

interface ResourceFormGuardProps<Resource> extends Omit<ResourceGuardProps<Resource>, 'query'> {
  query: UseQueryResult<Resource, ApiError>;
}

/** A ResourceGuard for a page with a form that starts from the resource's settings. */
export function ResourceFormGuard<Resource>({ query, ...props }: ResourceFormGuardProps<Resource>) {
  return <ResourceGuard {...props} query={useFormQuery(query)} />;
}
