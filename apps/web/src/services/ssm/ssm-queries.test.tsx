import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { createQueryClient } from '../../api/query-client';
import { errorBody, mockApi } from '../../test/test-utils';
import {
  useCreateParameter,
  useDecryptValue,
  useParameterEditState,
  useUpdateParameter,
  expirationPollInterval,
} from './ssm-queries';
import { createSecureParameter, PARAMETERS_URL, parameterUrl } from './ssm-test-data';

const NAME = '/app/secret';
const PLAIN_SECRET = 'plain-secret';
const SAVED = {
  body: { parameter: { name: NAME, version: 2, tier: 'Standard', replacedVersion: null } },
};

function setUp() {
  mockApi({
    [`GET ${parameterUrl(NAME)}`]: { body: { parameter: createSecureParameter(NAME) } },
    [parameterUrl(NAME, '/value?version=1')]: {
      body: { value: { value: PLAIN_SECRET, version: 1 } },
    },
    [`PUT ${parameterUrl(NAME)}`]: SAVED,
    [`POST ${PARAMETERS_URL}`]: { status: 201, ...SAVED },
  });
  const queryClient = createQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const cachedText = () =>
    JSON.stringify([
      queryClient
        .getQueryCache()
        .getAll()
        .map(({ state }) => state),
      queryClient
        .getMutationCache()
        .getAll()
        .map(({ state }) => state),
    ]);
  return { wrapper, cachedText };
}

describe('the plain text of a SecureString', () => {
  it('should leave the caches with the page that decrypted it', async () => {
    // Arrange
    const { wrapper, cachedText } = setUp();
    const { result, unmount } = renderHook(() => useDecryptValue({ name: NAME, version: 1 }), {
      wrapper,
    });
    await act(() => result.current.mutateAsync());
    expect(cachedText()).toContain(PLAIN_SECRET);

    // Act
    unmount();

    // Assert
    await waitFor(() => expect(cachedText()).not.toContain(PLAIN_SECRET));
  });

  it('should leave the caches with the edit form', async () => {
    // Arrange
    const { wrapper, cachedText } = setUp();
    const { result, unmount } = renderHook(
      () => ({ state: useParameterEditState(NAME), update: useUpdateParameter(NAME) }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.state.data?.value).toBe(PLAIN_SECRET));
    await act(() =>
      result.current.update.mutateAsync({
        value: `${PLAIN_SECRET}-2`,
        loaded: { version: 1, lastModifiedDate: null },
      }),
    );
    expect(cachedText()).toContain(`${PLAIN_SECRET}-2`);

    // Act
    unmount();

    // Assert
    await waitFor(() => expect(cachedText()).not.toContain(PLAIN_SECRET));
  });

  it('should leave the caches with the create form', async () => {
    // Arrange
    const { wrapper, cachedText } = setUp();
    const { result, unmount } = renderHook(() => useCreateParameter(), { wrapper });
    await act(() =>
      result.current.mutateAsync({ name: NAME, type: 'SecureString', value: PLAIN_SECRET }),
    );
    expect(cachedText()).toContain(PLAIN_SECRET);

    // Act
    unmount();

    // Assert
    await waitFor(() => expect(cachedText()).not.toContain(PLAIN_SECRET));
  });
});

describe('expirationPollInterval', () => {
  const NOW = Date.parse('2026-01-02T10:00:00.000Z');
  const expiringAt = (timestamp: string) => ({
    policies: [
      {
        type: 'Expiration',
        text: JSON.stringify({ Type: 'Expiration', Attributes: { Timestamp: timestamp } }),
        status: null,
      },
    ],
  });

  it('should look again when the parameter expires, and then until it is gone', () => {
    expect(expirationPollInterval(expiringAt('2026-01-02T10:01:00.000Z'), NOW)).toBe(60_000);
    expect(expirationPollInterval(expiringAt('2026-01-02T09:59:30.000Z'), NOW)).toBe(2000);
  });

  it('should not look again without an expiration, or for one that is far away or long ago', () => {
    expect(expirationPollInterval({ policies: [] }, NOW)).toBe(false);
    expect(expirationPollInterval(expiringAt('2026-03-02T10:00:00.000Z'), NOW)).toBe(false);
    expect(expirationPollInterval(expiringAt('2026-01-02T09:00:00.000Z'), NOW)).toBe(false);
  });
});

describe('useParameterEditState', () => {
  it('should open without a value when the key cannot decrypt it', async () => {
    // Arrange
    const { wrapper } = setUp();
    mockApi({
      [parameterUrl(NAME)]: { body: { parameter: createSecureParameter(NAME) } },
      [parameterUrl(NAME, '/value?version=1')]: {
        status: 400,
        body: errorBody('InvalidKeyId', 'The key is disabled.'),
      },
    });

    // Act
    const { result } = renderHook(() => useParameterEditState(NAME), { wrapper });

    // Assert
    await waitFor(() =>
      expect(result.current.data).toMatchObject({
        value: '',
        decryptionError: 'The key is disabled.',
      }),
    );
  });
});
