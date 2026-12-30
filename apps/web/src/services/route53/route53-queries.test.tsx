import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi } from '../../test/test-utils';
import { useCreateHealthCheck } from './health-checks-queries';
import { route53Keys, useCreateHostedZone, useCreateRecords } from './route53-queries';
import { ZONE_ID, ZONE_URL } from './route53-test-data';

interface Creation {
  mutateAsync: (input: never) => Promise<unknown>;
}

describe('a creation that failed', () => {
  // The API takes finished steps back. When that fails too, what it made is there
  it.each<[string, () => Creation, string, readonly unknown[]]>([
    [
      'records',
      () => useCreateRecords(ZONE_ID),
      `POST ${ZONE_URL}/records`,
      route53Keys.records(ZONE_ID),
    ],
    [
      'hosted zones',
      useCreateHostedZone,
      'POST /api/route53/hosted-zones',
      route53Keys.hostedZoneList,
    ],
    [
      'health checks',
      useCreateHealthCheck,
      'POST /api/route53/health-checks',
      route53Keys.healthChecks,
    ],
  ])('should have the list of %s read again', async (_, useCreation, url, queryKey) => {
    // Arrange
    const reason = 'Refused. The records were created without their protection.';
    mockApi({ [url]: { status: 400, body: errorBody('InvalidInput', reason) } });
    const queryClient = new QueryClient();
    queryClient.setQueryData(queryKey, []);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(useCreation, { wrapper });

    // Act
    const creation = result.current.mutateAsync({} as never);

    // Assert
    await expect(creation).rejects.toThrow(reason);
    expect(queryClient.getQueryState(queryKey)?.isInvalidated).toBe(true);
  });
});
