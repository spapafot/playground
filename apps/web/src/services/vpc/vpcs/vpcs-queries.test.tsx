import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { mockApi } from '../../../test/test-utils';
import { vpcQueryKeys } from '../vpc-query-keys';
import { VPC_ID, vpcApi } from './vpc-test-data';
import { useDeleteVpc } from './vpcs-queries';

describe('useDeleteVpc', () => {
  it('should refresh the lists of everything that goes with the VPC', async () => {
    // Arrange
    mockApi({ [`DELETE ${vpcApi(VPC_ID)}`]: { status: 204 } });
    const queryClient = new QueryClient();
    const lists = [
      vpcQueryKeys.area('vpcs'),
      vpcQueryKeys.area('subnets'),
      vpcQueryKeys.area('nat-gateways'),
      vpcQueryKeys.area('network-acls'),
    ];
    for (const list of lists) queryClient.setQueryData(list, []);
    queryClient.setQueryData(vpcQueryKeys.resource('vpcs', VPC_ID), {});
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useDeleteVpc(), { wrapper });

    // Act
    await result.current.mutateAsync(VPC_ID);

    // Assert
    expect(lists.map((list) => queryClient.getQueryState(list)?.isInvalidated)).toEqual(
      lists.map(() => true),
    );
    expect(queryClient.getQueryData(vpcQueryKeys.resource('vpcs', VPC_ID))).toBeUndefined();
  });
});
