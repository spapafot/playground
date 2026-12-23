import CollectionPreferences, {
  type CollectionPreferencesProps,
} from '@cloudscape-design/components/collection-preferences';
import type { GridProps } from '@cloudscape-design/components/grid';
import { useState } from 'react';

import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';

/** Longer names are cut unless the lines wrap, so that they push no column out of view. */
export const TEXT_COLUMN_MAX_WIDTH = 300;

const PAGE_SIZE_OPTIONS = [10, 25, 50];

/** The scope select beside the filter, stacked on narrow screens. */
export const SCOPE_FILTER_GRID: GridProps.ElementDefinition[] = [
  { colspan: { default: 12, xs: 4 } },
  { colspan: { default: 12, xs: 8 } },
];

export interface ColumnOption {
  id: string;
  label: string;
  alwaysVisible?: boolean;
}

export interface ListPreferencesState {
  pageSize: number;
  wrapLines: boolean;
  contentDisplay: ReadonlyArray<CollectionPreferencesProps.ContentDisplayItem>;
}

/** Page size, wrap lines and column visibility, with some columns hidden at first. */
export function useListPreferences(
  columns: readonly ColumnOption[],
  hiddenByDefault: readonly string[],
) {
  return useState<ListPreferencesState>(() => ({
    pageSize: DEFAULT_PAGE_SIZE,
    wrapLines: false,
    contentDisplay: columns.map((column) => ({
      id: column.id,
      visible: !hiddenByDefault.includes(column.id),
    })),
  }));
}

interface ListPreferencesProps {
  preferences: ListPreferencesState;
  columns: readonly ColumnOption[];
  /** Plural resource name for the page sizes, for example "volumes". */
  resourceLabel: string;
  onChange: (preferences: ListPreferencesState) => void;
}

/** The console's list Preferences with column visibility, which TablePreferences does not have. */
export function ListPreferences({
  preferences,
  columns,
  resourceLabel,
  onChange,
}: ListPreferencesProps) {
  return (
    <CollectionPreferences
      title="Preferences"
      confirmLabel="Confirm"
      cancelLabel="Cancel"
      preferences={preferences}
      pageSizePreference={{
        title: 'Page size',
        options: PAGE_SIZE_OPTIONS.map((value) => ({ value, label: `${value} ${resourceLabel}` })),
      }}
      wrapLinesPreference={{
        label: 'Wrap lines',
        description: 'Select to see all the text and wrap the lines',
      }}
      contentDisplayPreference={{
        title: 'Column preferences',
        description: 'Customize the columns visibility and order.',
        options: columns.map((column) => ({
          id: column.id,
          label: column.label,
          alwaysVisible: column.alwaysVisible,
        })),
      }}
      onConfirm={({ detail }) =>
        onChange({
          pageSize: detail.pageSize ?? DEFAULT_PAGE_SIZE,
          wrapLines: detail.wrapLines ?? false,
          contentDisplay: detail.contentDisplay ?? preferences.contentDisplay,
        })
      }
    />
  );
}
