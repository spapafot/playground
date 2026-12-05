import CollectionPreferences from '@cloudscape-design/components/collection-preferences';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';

const PAGE_SIZE_OPTIONS = [10, 25, 50];

export interface ListPreferences {
  pageSize: number;
  contentDisplay: ReadonlyArray<{ id: string; visible: boolean }>;
}

/** Page size and column visibility, every column visible by default as captured. */
export function useListPreferences<Item>(columns: readonly TableProps.ColumnDefinition<Item>[]) {
  const defaultDisplay = columns.map((column) => ({ id: column.id ?? '', visible: true }));
  return useState<ListPreferences>({ pageSize: DEFAULT_PAGE_SIZE, contentDisplay: defaultDisplay });
}

interface ColumnPreferencesProps<Item> {
  columns: readonly TableProps.ColumnDefinition<Item>[];
  /** "load balancers", "target groups", ... */
  resourceLabel: string;
  preferences: ListPreferences;
  onChange: (preferences: ListPreferences) => void;
}

export function ColumnPreferences<Item>({
  columns,
  resourceLabel,
  preferences,
  onChange,
}: ColumnPreferencesProps<Item>) {
  const [firstColumn] = columns;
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
      contentDisplayPreference={{
        title: 'Column preferences',
        description: 'Customize the columns visibility and order.',
        options: columns.map((column) => ({
          id: column.id ?? '',
          label: String(column.header),
          alwaysVisible: column.id === firstColumn?.id,
        })),
      }}
      onConfirm={({ detail }) =>
        onChange({
          pageSize: detail.pageSize ?? DEFAULT_PAGE_SIZE,
          contentDisplay: detail.contentDisplay ?? preferences.contentDisplay,
        })
      }
    />
  );
}
