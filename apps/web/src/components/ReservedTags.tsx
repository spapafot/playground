import FormField from '@cloudscape-design/components/form-field';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { EMPTY_VALUE } from '../config';
import { reservedTags } from '../utils/tags';

const COLUMNS = 2;

/** Above a TagsEditor: the tags of AWS, for reading only. Nothing when there are none. */
export function ReservedTags({ tags }: { tags: Readonly<Record<string, string>> }) {
  const entries = Object.entries(reservedTags(tags));
  if (entries.length === 0) return null;
  return (
    <FormField
      label="Tags of AWS services"
      description="AWS sets the tags whose key starts with aws:, so you cannot change or remove them."
      stretch
    >
      <KeyValuePairs
        columns={COLUMNS}
        items={entries.map(([key, value]) => ({ label: key, value: value || EMPTY_VALUE }))}
      />
    </FormField>
  );
}
