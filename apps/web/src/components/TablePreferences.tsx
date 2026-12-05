import CollectionPreferences from '@cloudscape-design/components/collection-preferences';

export const DEFAULT_PAGE_SIZE = 10;
const DEFAULT_PAGE_SIZE_OPTIONS: readonly number[] = [10, 25, 50];

interface WrapLinesPreference {
  value: boolean;
  onChange: (wrapLines: boolean) => void;
}

interface TablePreferencesProps {
  pageSize: number;
  /** Plural resource name, for example "buckets". */
  resourceLabel: string;
  onPageSizeChange: (pageSize: number) => void;
  /** Adds the "Wrap lines" option for tables that offer it. */
  wrapLines?: WrapLinesPreference;
  /** Page sizes to offer, for tables whose console default is larger (S3 lists 100). */
  pageSizeOptions?: readonly number[];
}

export function TablePreferences({
  pageSize,
  resourceLabel,
  onPageSizeChange,
  wrapLines,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
}: TablePreferencesProps) {
  return (
    <CollectionPreferences
      title="Preferences"
      confirmLabel="Confirm"
      cancelLabel="Cancel"
      preferences={{ pageSize, wrapLines: wrapLines?.value }}
      pageSizePreference={{
        title: 'Page size',
        options: pageSizeOptions.map((value) => ({
          value,
          label: `${value} ${resourceLabel}`,
        })),
      }}
      wrapLinesPreference={
        wrapLines && {
          label: 'Wrap lines',
          description: 'Select to see all the text and wrap the lines',
        }
      }
      onConfirm={({ detail }) => {
        onPageSizeChange(detail.pageSize ?? DEFAULT_PAGE_SIZE);
        wrapLines?.onChange(detail.wrapLines ?? false);
      }}
    />
  );
}
