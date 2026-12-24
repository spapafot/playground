import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi } from '../../../test/test-utils';
import { vpcQueryKeys } from '../vpc-query-keys';
import { VPC_ID, vpcApi } from './vpc-test-data';
import { useDeleteVpc } from './vpcs-queries';

const LISTS = [
  vpcQueryKeys.area('vpcs'),
  vpcQueryKeys.area('subnets'),
  vpcQueryKeys.area('nat-gateways'),
  vpcQueryKeys.area('network-acls'),
];

function renderDelete() {
  const queryClient = new QueryClient();
  for (const list of LISTS) queryClient.setQueryData(list, []);
  queryClient.setQueryData(vpcQueryKeys.resource('vpcs', VPC_ID), {});
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, ...renderHook(() => useDeleteVpc(), { wrapper }) };
}

describe('useDeleteVpc', () => {
  it('should refresh the lists after a failure too: parts of the VPC can be gone', async () => {
    // Arrange
    mockApi({ [`DELETE ${vpcApi(VPC_ID)}`]: { status: 409, body: errorBody('Failed', 'No') } });
    const { queryClient, result } = renderDelete();

    // Act
    await expect(result.current.mutateAsync(VPC_ID)).rejects.toThrow('No');

    // Assert
    expect(LISTS.map((list) => queryClient.getQueryState(list)?.isInvalidated)).toEqual(
      LISTS.map(() => true),
    );
  });

  it('should refresh the lists of everything that goes with the VPC', async () => {
    // Arrange
    mockApi({ [`DELETE ${vpcApi(VPC_ID)}`]: { status: 204 } });
    const { queryClient, result } = renderDelete();

    // Act
    await result.current.mutateAsync(VPC_ID);

    // Assert
    expect(LISTS.map((list) => queryClient.getQueryState(list)?.isInvalidated)).toEqual(
      LISTS.map(() => true),
    );
    expect(queryClient.getQueryData(vpcQueryKeys.resource('vpcs', VPC_ID))).toBeUndefined();
  });
});
