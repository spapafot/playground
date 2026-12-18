import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { GraphTimeRange } from '../../time-range/graph-time-range';
import { GraphTimeRangeControl } from '../../time-range/GraphTimeRangeControl';
import { useFavoriteDashboards } from '../dashboard-favorites';
import { DashboardRefreshButton } from './DashboardRefreshButton';

export type DashboardAction = 'save-as' | 'rename' | 'delete' | 'source';

const ACTION_IDS: readonly DashboardAction[] = ['save-as', 'rename', 'delete', 'source'];

function isDashboardAction(id: string): id is DashboardAction {
  return (ACTION_IDS as readonly string[]).includes(id);
}

interface DashboardHeaderProps {
  name: string;
  range: GraphTimeRange;
  onRangeChange: (range: GraphTimeRange) => void;
  autoRefreshId: string;
  onAutoRefreshChange: (id: string) => void;
  onRefresh: () => void;
  hasChanges: boolean;
  isSaving: boolean;
  onSave: () => void;
  onAddWidget: () => void;
  onAction: (action: DashboardAction) => void;
}

/** The dashboard's name with its favorite star, the time range, refresh, Actions and Save. */
export function DashboardHeader({
  name,
  range,
  onRangeChange,
  autoRefreshId,
  onAutoRefreshChange,
  onRefresh,
  hasChanges,
  isSaving,
  onSave,
  onAddWidget,
  onAction,
}: DashboardHeaderProps) {
  const favorites = useFavoriteDashboards();
  const isFavorite = favorites.isFavorite(name);

  return (
    <Header
      variant="h1"
      info={
        <Button
          variant="icon"
          iconName={isFavorite ? 'star-filled' : 'star'}
          ariaLabel={isFavorite ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
          onClick={() => favorites.toggle(name)}
        />
      }
      actions={
        <SpaceBetween direction="horizontal" size="xs" alignItems="center">
          <GraphTimeRangeControl value={range} onChange={onRangeChange} />
          <DashboardRefreshButton
            autoRefreshId={autoRefreshId}
            onAutoRefreshChange={onAutoRefreshChange}
            onRefresh={onRefresh}
          />
          <Button onClick={onAddWidget}>Add widget</Button>
          <ButtonDropdown
            items={[
              { id: 'save-as', text: 'Save dashboard as' },
              {
                id: 'rename',
                text: 'Rename dashboard',
                disabled: hasChanges,
                disabledReason: 'Save or discard the changes first.',
              },
              { id: 'delete', text: 'Delete dashboard' },
              { id: 'source', text: 'View/edit source' },
            ]}
            onItemClick={({ detail }) => {
              if (isDashboardAction(detail.id)) onAction(detail.id);
            }}
          >
            Actions
          </ButtonDropdown>
          <Button variant="primary" disabled={!hasChanges} loading={isSaving} onClick={onSave}>
            Save
          </Button>
        </SpaceBetween>
      }
    >
      {name}
    </Header>
  );
}
