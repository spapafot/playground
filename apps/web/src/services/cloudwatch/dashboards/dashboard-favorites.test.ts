import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
  FAVORITE_DASHBOARDS_KEY,
  replaceFavoriteDashboard,
  useFavoriteDashboards,
} from './dashboard-favorites';

describe('useFavoriteDashboards', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('should star and unstar a dashboard and keep it in storage', () => {
    // Arrange
    const { result } = renderHook(() => useFavoriteDashboards());

    // Act
    act(() => result.current.toggle('orders'));

    // Assert
    expect(result.current.names).toEqual(['orders']);
    expect(result.current.isFavorite('orders')).toBe(true);
    expect(window.localStorage.getItem(FAVORITE_DASHBOARDS_KEY)).toBe('["orders"]');
    act(() => result.current.toggle('orders'));
    expect(result.current.names).toEqual([]);
  });

  it.each(['not json', '{"a":1}', '[1, "orders", null, "orders"]'])(
    'should read only the names from %s',
    (stored) => {
      window.localStorage.setItem(FAVORITE_DASHBOARDS_KEY, stored);

      const { result } = renderHook(() => useFavoriteDashboards());

      expect(result.current.names).toEqual(stored.includes('orders') ? ['orders'] : []);
    },
  );

  it('should follow a renamed dashboard and drop a deleted one', () => {
    // Arrange
    window.localStorage.setItem(FAVORITE_DASHBOARDS_KEY, '["a","b"]');
    const { result } = renderHook(() => useFavoriteDashboards());

    // Act
    act(() => replaceFavoriteDashboard('a', 'renamed'));
    act(() => replaceFavoriteDashboard('b', null));

    // Assert
    expect(result.current.names).toEqual(['renamed']);
  });
});
