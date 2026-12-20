import Select from '@cloudscape-design/components/select';

import { useTables } from '../dynamodb-queries';

interface TableSelectProps {
  value: string;
  onChange: (tableName: string) => void;
  ariaLabel: string;
  invalid?: boolean;
}

/** Picks one of the account's tables, for the backup, export and bulk put forms. */
export function TableSelect({ value, onChange, ariaLabel, invalid }: TableSelectProps) {
  const tables = useTables();
  return (
    <Select
      selectedOption={value ? { label: value, value } : null}
      options={(tables.data ?? []).map((table) => ({ label: table.name, value: table.name }))}
      statusType={tables.isPending ? 'loading' : tables.error ? 'error' : 'finished'}
      loadingText="Loading tables"
      errorText="The tables couldn't be loaded."
      placeholder="Choose a table"
      filteringType="auto"
      ariaLabel={ariaLabel}
      invalid={invalid}
      empty="No tables"
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
    />
  );
}
