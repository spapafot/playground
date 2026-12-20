import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { replaceFavoriteDashboard } from '../dashboards/dashboard-favorites';
import {
  MAX_RECENT_DASHBOARDS,
  RECENT_DASHBOARDS_KEY,
  recordRecentDashboard,
  replaceRecentDashboard,
  useRecentDashboards,
} from './recent-dashboards';

describe('useRecentDashboards', () => {
  it('should list visited dashboards newest first without repeats', () => {
    // Arrange
    const { result } = renderHook(() => useRecentDashboards());

    // Act
    act(() => {
      recordRecentDashboard('orders');
      recordRecentDashboard('billing');
      recordRecentDashboard('orders');
    });

    // Assert
    expect(result.current).toEqual(['orders', 'billing']);
    expect(window.localStorage.getItem(RECENT_DASHBOARDS_KEY)).toBe('["orders","billing"]');
  });

  it(`should keep only the newest ${MAX_RECENT_DASHBOARDS} dashboards`, () => {
    // Arrange
    const names = Array.from({ length: MAX_RECENT_DASHBOARDS + 2 }, (_, index) => `d${index}`);

    // Act
    names.forEach(recordRecentDashboard);

    // Assert
    const { result } = renderHook(() => useRecentDashboards());
    expect(result.current).toEqual(names.slice(-MAX_RECENT_DASHBOARDS).reverse());
  });

  it.each(['not json', '{"a":1}', '[1, "orders", null, "", "orders"]'])(
    'should read only the names from %s',
    (stored) => {
      window.localStorage.setItem(RECENT_DASHBOARDS_KEY, stored);

      const { result } = renderHook(() => useRecentDashboards());

      expect(result.current).toEqual(stored.includes('orders') ? ['orders'] : []);
    },
  );

  it('should follow a rename in place and drop a deleted dashboard', () => {
    // Arrange
    ['a', 'b', 'c'].forEach(recordRecentDashboard);
    const { result } = renderHook(() => useRecentDashboards());

    // Act
    act(() => replaceRecentDashboard('b', 'b2'));
    act(() => replaceRecentDashboard('c', null));

    // Assert
    expect(result.current).toEqual(['b2', 'a']);
  });

  it('should follow the renames and deletes the favorites get', () => {
    // Arrange
    ['a', 'b'].forEach(recordRecentDashboard);
    const { result } = renderHook(() => useRecentDashboards());

    // Act
    act(() => replaceFavoriteDashboard('a', null));

    // Assert
    expect(result.current).toEqual(['b']);
  });
});
