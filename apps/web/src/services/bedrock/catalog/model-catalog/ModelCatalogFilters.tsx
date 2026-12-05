import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { formatModality } from '../../components/model-selection';
import type { CatalogFacets, CatalogFilters, FacetOption } from './model-catalog-filters';

/** The console lists ten providers, then "Show <n> more". */
const VISIBLE_PROVIDER_COUNT = 10;

type FilterGroup = keyof CatalogFilters;

interface FilterGroupSectionProps {
  title: string;
  options: FacetOption[];
  selected: string[];
  formatLabel?: (value: string) => string;
  /** Lists the first ten options until "Show <n> more" is chosen. */
  collapsible?: boolean;
  onChange: (selected: string[]) => void;
}

function FilterGroupSection({
  title,
  options,
  selected,
  formatLabel = (value) => value,
  collapsible = false,
  onChange,
}: FilterGroupSectionProps) {
  const [showAll, setShowAll] = useState(false);
  const hiddenCount = collapsible ? Math.max(options.length - VISIBLE_PROVIDER_COUNT, 0) : 0;
  const visibleOptions =
    hiddenCount > 0 && !showAll ? options.slice(0, VISIBLE_PROVIDER_COUNT) : options;

  function toggle(value: string, checked: boolean): void {
    onChange(checked ? [...selected, value] : selected.filter((item) => item !== value));
  }

  return (
    <ExpandableSection headerText={title} variant="footer" defaultExpanded>
      <SpaceBetween size="xxs">
        {visibleOptions.map((option) => (
          <Checkbox
            key={option.value}
            checked={selected.includes(option.value)}
            onChange={({ detail }) => toggle(option.value, detail.checked)}
          >
            {`${formatLabel(option.value)} (${option.count})`}
          </Checkbox>
        ))}
        {hiddenCount > 0 && (
          <Box padding={{ top: 'xxs' }}>
            <Link onFollow={() => setShowAll((current) => !current)}>
              {showAll ? 'Show fewer' : `Show ${hiddenCount} more`}
            </Link>
          </Box>
        )}
      </SpaceBetween>
    </ExpandableSection>
  );
}

interface ModelCatalogFiltersProps {
  facets: CatalogFacets;
  filters: CatalogFilters;
  onChange: (filters: CatalogFilters) => void;
}

/** The console's Filters panel, without "Spotlight" (console picks, not in the emulator). */
export function ModelCatalogFilters({ facets, filters, onChange }: ModelCatalogFiltersProps) {
  function change(group: FilterGroup, selected: string[]): void {
    onChange({ ...filters, [group]: selected });
  }

  // The console's panel has no container border, only the heading and the sections
  return (
    <SpaceBetween size="s">
      <Header variant="h2">Filters</Header>
      <SpaceBetween size="s">
        <FilterGroupSection
          title="Providers"
          options={facets.providers}
          selected={filters.providers}
          collapsible
          onChange={(selected) => change('providers', selected)}
        />
        <FilterGroupSection
          title="Input modalities"
          options={facets.inputModalities}
          selected={filters.inputModalities}
          formatLabel={formatModality}
          onChange={(selected) => change('inputModalities', selected)}
        />
        <FilterGroupSection
          title="Output modalities"
          options={facets.outputModalities}
          selected={filters.outputModalities}
          formatLabel={formatModality}
          onChange={(selected) => change('outputModalities', selected)}
        />
      </SpaceBetween>
    </SpaceBetween>
  );
}
