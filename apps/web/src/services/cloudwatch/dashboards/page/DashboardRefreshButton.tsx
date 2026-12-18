import ButtonDropdown from '@cloudscape-design/components/button-dropdown';

import { AUTO_REFRESH_OPTIONS } from './use-dashboard-refresh';

interface DashboardRefreshButtonProps {
  autoRefreshId: string;
  onAutoRefreshChange: (id: string) => void;
  onRefresh: () => void;
}

/** Refresh, with the auto refresh intervals in its dropdown (built without a capture). */
export function DashboardRefreshButton({
  autoRefreshId,
  onAutoRefreshChange,
  onRefresh,
}: DashboardRefreshButtonProps) {
  return (
    <ButtonDropdown
      mainAction={{ iconName: 'refresh', ariaLabel: 'Refresh', onClick: onRefresh }}
      ariaLabel="Auto refresh"
      items={[
        {
          id: 'auto-refresh',
          text: 'Auto refresh',
          items: AUTO_REFRESH_OPTIONS.map((option) => ({
            id: option.id,
            text: option.text,
            itemType: 'checkbox' as const,
            checked: option.id === autoRefreshId,
          })),
        },
      ]}
      onItemClick={({ detail }) => onAutoRefreshChange(detail.id)}
    />
  );
}
