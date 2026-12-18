import Input from '@cloudscape-design/components/input';
import { useState } from 'react';

interface SchemaKeywordSearchProps {
  /** Called with the trimmed keywords on Enter, and with "" once the box is cleared. */
  onSearch: (keywords: string) => void;
}

/**
 * EventBridge's keyword search through a registry, which also looks inside the schemas. Built
 * without a capture. The name filter of the table only looks at the names it has loaded.
 */
export function SchemaKeywordSearch({ onSearch }: SchemaKeywordSearchProps) {
  const [draft, setDraft] = useState('');

  return (
    <Input
      type="search"
      value={draft}
      placeholder="Search by keyword"
      ariaLabel="Search schemas by keyword"
      onChange={({ detail }) => {
        setDraft(detail.value);
        if (!detail.value.trim()) onSearch('');
      }}
      onKeyDown={({ detail }) => {
        if (detail.key === 'Enter') onSearch(draft.trim());
      }}
    />
  );
}
