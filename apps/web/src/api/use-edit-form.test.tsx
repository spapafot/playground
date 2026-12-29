import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { ApiError } from './client';
import { useEditForm } from './use-edit-form';

const QUERY_KEY = ['rule'];
const HTTP_CONFLICT = 409;

interface Rule {
  name: string;
  state: string;
  pattern: string;
}

const OPENED: Rule = { name: 'orders', state: 'ENABLED', pattern: '{}' };

function renderEditForm() {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const toValues = ({ state, pattern }: Rule) => ({ state, pattern });
  const describeRule = ({ state, pattern }: Omit<Rule, 'name'>) => ({
    State: state,
    Pattern: pattern,
  });
  const { result } = renderHook(
    () => useEditForm(QUERY_KEY, OPENED, toValues, { describe: describeRule }),
    { wrapper },
  );
  return { result, queryClient };
}

describe('useEditForm', () => {
  it('should keep the typed values and take over the rest after a change made elsewhere', () => {
    // Arrange
    const { result, queryClient } = renderEditForm();
    act(() => result.current.change({ pattern: '{"source":["mine"]}' }));
    queryClient.setQueryData(QUERY_KEY, { ...OPENED, state: 'DISABLED', pattern: '{"a":[1]}' });

    // Act
    act(() => {
      result.current.reloadAfter(new ApiError(HTTP_CONFLICT, 'ChangedSinceOpened', 'Changed.'));
    });

    // Assert
    expect(result.current.hasChanged).toBe(true);
    expect(result.current.opened).toEqual({ state: 'DISABLED', pattern: '{"a":[1]}' });
    expect(result.current.values).toEqual({ state: 'DISABLED', pattern: '{"source":["mine"]}' });
  });

  it('should name the stored values that the next save replaces', () => {
    // Arrange
    const { result, queryClient } = renderEditForm();
    act(() => result.current.change({ pattern: '{"source":["mine"]}' }));
    expect(result.current.replaced).toEqual([]);
    queryClient.setQueryData(QUERY_KEY, { ...OPENED, state: 'DISABLED', pattern: '{"a":[1]}' });

    // Act
    act(() => {
      result.current.reloadAfter(new ApiError(HTTP_CONFLICT, 'ChangedSinceOpened', 'Changed.'));
    });

    // Assert: the state is taken over, so nothing is lost there
    expect(result.current.replaced).toEqual([{ label: 'Pattern', text: '{"a":[1]}' }]);
    expect(result.current.firstOpened).toEqual({ state: 'ENABLED', pattern: '{}' });
  });

  it('should start from the stored state after a save, with what was typed meanwhile', () => {
    // Arrange: a save that was refused once and then went through
    const { result, queryClient } = renderEditForm();
    act(() => result.current.change({ state: 'DISABLED' }));
    act(() => {
      result.current.reloadAfter(new ApiError(HTTP_CONFLICT, 'ChangedSinceOpened', 'Changed.'));
    });
    const saved = result.current.values;
    act(() => result.current.change({ pattern: '{"source":["mine"]}' }));
    queryClient.setQueryData(QUERY_KEY, { ...OPENED, state: 'DISABLED' });

    // Act
    act(() => result.current.continueAfterSave(saved));

    // Assert
    expect(result.current.opened).toEqual({ state: 'DISABLED', pattern: '{}' });
    expect(result.current.values).toEqual({ state: 'DISABLED', pattern: '{"source":["mine"]}' });
    expect(result.current.hasChanged).toBe(false);
    expect(result.current.replaced).toEqual([]);
  });

  it('should not take an old state for the saved one when it could not be read again', async () => {
    // Arrange
    const { result, queryClient } = renderEditForm();
    queryClient.setQueryData(QUERY_KEY, OPENED);
    act(() => result.current.change({ state: 'DISABLED' }));
    await queryClient.invalidateQueries({ queryKey: QUERY_KEY });

    // Act
    act(() => result.current.continueAfterSave(result.current.values));

    // Assert
    expect(result.current.values).toEqual({ state: 'DISABLED', pattern: '{}' });
  });

  it('should keep the opened values after any other failure', () => {
    // Arrange
    const { result, queryClient } = renderEditForm();
    queryClient.setQueryData(QUERY_KEY, { ...OPENED, state: 'DISABLED' });

    // Act
    let isReloaded = true;
    act(() => {
      isReloaded = result.current.reloadAfter(new ApiError(500, 'InternalError', 'Failed.'));
    });

    // Assert
    expect(isReloaded).toBe(false);
    expect(result.current.hasChanged).toBe(false);
    expect(result.current.opened).toEqual({ state: 'ENABLED', pattern: '{}' });
  });
});
