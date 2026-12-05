import CollectionPreferences from '@cloudscape-design/components/collection-preferences';

/** The console lists 300 objects per page. */
export const DEFAULT_OBJECTS_PAGE_SIZE = 300;
const PAGE_SIZE_OPTIONS = [25, 50, 100, DEFAULT_OBJECTS_PAGE_SIZE];

export interface ObjectsPreferences {
  pageSize: number;
  wrapLines: boolean;
  contentDensity: 'comfortable' | 'compact';
}

export const DEFAULT_OBJECTS_PREFERENCES: ObjectsPreferences = {
  pageSize: DEFAULT_OBJECTS_PAGE_SIZE,
  wrapLines: false,
  contentDensity: 'comfortable',
};

interface ObjectsTablePreferencesProps {
  preferences: ObjectsPreferences;
  onChange: (preferences: ObjectsPreferences) => void;
}

export function ObjectsTablePreferences({ preferences, onChange }: ObjectsTablePreferencesProps) {
  return (
    <CollectionPreferences
      title="Preferences"
      confirmLabel="Confirm"
      cancelLabel="Cancel"
      preferences={preferences}
      pageSizePreference={{
        title: 'Page size',
        options: PAGE_SIZE_OPTIONS.map((value) => ({ value, label: `${value} objects` })),
      }}
      wrapLinesPreference={{
        label: 'Wrap lines',
        description: 'Select to see all the text and wrap the lines',
      }}
      contentDensityPreference={{
        label: 'Compact mode',
        description: 'Select to display content in a denser, more compact mode',
      }}
      onConfirm={({ detail }) =>
        onChange({
          pageSize: detail.pageSize ?? DEFAULT_OBJECTS_PAGE_SIZE,
          wrapLines: detail.wrapLines ?? false,
          contentDensity: detail.contentDensity ?? 'comfortable',
        })
      }
    />
  );
}
