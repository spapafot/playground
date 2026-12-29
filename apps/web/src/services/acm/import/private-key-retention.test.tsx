import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { mockApi } from '../../../test/test-utils';
import { useImportCertificate } from '../acm-queries';
import { CERTIFICATE_PEM, FIRST_ID, IMPORT_URL, PRIVATE_KEY_PEM } from '../acm-test-data';

describe('useImportCertificate', () => {
  it('should drop the private key from the cache once the form is gone', async () => {
    // Arrange
    mockApi({
      [`POST ${IMPORT_URL}`]: { status: 201, body: { certificate: { arn: 'arn', id: FIRST_ID } } },
    });
    const queryClient = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result, unmount } = renderHook(() => useImportCertificate(), { wrapper });
    await act(() =>
      result.current.mutateAsync({
        certificateBody: CERTIFICATE_PEM,
        privateKey: PRIVATE_KEY_PEM,
        tags: {},
      }),
    );

    // Act
    unmount();

    // Assert
    await waitFor(() => expect(queryClient.getMutationCache().getAll()).toEqual([]));
    expect(
      JSON.stringify(
        queryClient
          .getQueryCache()
          .getAll()
          .map(({ state }) => state),
      ),
    ).not.toContain('PRIVATE KEY');
  });
});
