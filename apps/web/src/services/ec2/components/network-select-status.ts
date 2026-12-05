import type { SelectProps } from '@cloudscape-design/components/select';

import type { ApiError } from '../../../api/client';

interface LookupState {
  isPending: boolean;
  error: ApiError | null;
  refetch: () => unknown;
}

/** The loading and error props every network picker passes to its Select or Multiselect. */
export function lookupStatusProps(
  lookup: LookupState,
  loadingText: string,
): Pick<SelectProps, 'statusType' | 'loadingText' | 'errorText' | 'recoveryText' | 'onLoadItems'> {
  if (lookup.isPending) return { statusType: 'loading', loadingText };
  if (lookup.error) {
    return {
      statusType: 'error',
      errorText: lookup.error.message,
      recoveryText: 'Retry',
      onLoadItems: ({ detail }) => {
        if (detail.firstPage) void lookup.refetch();
      },
    };
  }
  return { statusType: 'finished' };
}
