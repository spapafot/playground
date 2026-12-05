import CollectionPreferences, {
  type CollectionPreferencesProps,
} from '@cloudscape-design/components/collection-preferences';

import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';
import { CONTENT_DISPLAY_OPTIONS, DEFAULT_CONTENT_DISPLAY } from './tables-list-columns';

const PAGE_SIZE_OPTIONS = [10, 25, 50];

export interface TablesListPreferenceValues {
  pageSize: number;
  wrapLines: boolean;
  contentDisplay: ReadonlyArray<CollectionPreferencesProps.ContentDisplayColumn>;
}

export const DEFAULT_TABLES_LIST_PREFERENCES: TablesListPreferenceValues = {
  pageSize: DEFAULT_PAGE_SIZE,
  wrapLines: false,
  contentDisplay: DEFAULT_CONTENT_DISPLAY,
};

function isColumn(
  item: CollectionPreferencesProps.ContentDisplayItem,
): item is CollectionPreferencesProps.ContentDisplayColumn {
  return item.type !== 'group';
}

interface TablesListPreferencesProps {
  preferences: TablesListPreferenceValues;
  onChange: (preferences: TablesListPreferenceValues) => void;
}

/** Page size, wrap lines and column visibility, the console's usual table preferences. */
export function TablesListPreferences({ preferences, onChange }: TablesListPreferencesProps) {
  return (
    <CollectionPreferences
      title="Preferences"
      confirmLabel="Confirm"
      cancelLabel="Cancel"
      preferences={preferences}
      pageSizePreference={{
        title: 'Page size',
        options: PAGE_SIZE_OPTIONS.map((value) => ({ value, label: `${value} tables` })),
      }}
      wrapLinesPreference={{
        label: 'Wrap lines',
        description: 'Select to see all the text and wrap the lines',
      }}
      contentDisplayPreference={{
        title: 'Column preferences',
        description: 'Customize the columns visibility and order.',
        options: CONTENT_DISPLAY_OPTIONS,
      }}
      onConfirm={({ detail }) =>
        onChange({
          pageSize: detail.pageSize ?? DEFAULT_PAGE_SIZE,
          wrapLines: detail.wrapLines ?? false,
          contentDisplay: (detail.contentDisplay ?? DEFAULT_CONTENT_DISPLAY).filter(isColumn),
        })
      }
    />
  );
}
