import type { UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';

type FormQuery<Data> = Pick<
  UseQueryResult<Data, ApiError>,
  'data' | 'error' | 'isFetchedAfterMount' | 'refetch'
>;

/**
 * A query for a page with a form. It has no data until that was read after the page opened, since
 * a cached state can be minutes old. Later, a read that fails is no error: it must not close the
 * form.
 */
export function useFormQuery<Data>(query: FormQuery<Data>): FormQuery<Data> {
  const [isOpen, setIsOpen] = useState(false);
  const { data, error, isFetchedAfterMount } = query;
  if (!isOpen && !error && isFetchedAfterMount && data !== undefined) setIsOpen(true);
  return isOpen ? { ...query, error: null } : { ...query, data: undefined };
}
