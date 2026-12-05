import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TextFilter from '@cloudscape-design/components/text-filter';
import type { ReactNode } from 'react';

import { greeting } from '../lightsail-format';

export const HOME_FILTER_LABEL = 'Filter by name, location, tag, or type';
const FILTER_WIDTH_PX = 320;

interface HomeHeaderProps {
  filterText: string;
  onFilterChange: (filterText: string) => void;
  /** The create button the console puts on the right once the list has resources. */
  actions?: ReactNode;
  /** The match count once a filter is typed, for example "2 matches". */
  countText?: string;
}

/**
 * The header of the console's home-style pages (Instances, Containers, Databases, Networking,
 * Storage, Domains & DNS, Snapshots): the time-of-day greeting on the left and, on the same
 * row to its right, the filter box (then any create button).
 */
export function HomeHeader({ filterText, onFilterChange, actions, countText }: HomeHeaderProps) {
  // The console's filter is about 320px wide; in a header slot it would shrink to fit
  const filter = (
    <div style={{ width: FILTER_WIDTH_PX, maxWidth: '100%' }}>
      <TextFilter
        filteringText={filterText}
        filteringPlaceholder={HOME_FILTER_LABEL}
        filteringAriaLabel={HOME_FILTER_LABEL}
        countText={filterText ? countText : undefined}
        onChange={({ detail }) => onFilterChange(detail.filteringText)}
      />
    </div>
  );
  return (
    <Header
      variant="h1"
      actions={
        <SpaceBetween direction="horizontal" size="xs" alignItems="center">
          {filter}
          {actions}
        </SpaceBetween>
      }
    >
      {greeting()}
    </Header>
  );
}
