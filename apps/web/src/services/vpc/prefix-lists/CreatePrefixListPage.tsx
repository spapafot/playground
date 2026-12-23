import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import { useState } from 'react';

import { CreateResourceForm } from '../components/CreateResourceForm';
import { prefixListPaths } from '../vpc-paths';
import { EntriesEditor } from './EntriesEditor';
import {
  type EntryDraft,
  hasEntryErrors,
  MAX_ENTRY_CHANGES,
  toEntries,
  validateEntries,
  validateMaxEntries,
  validateName,
} from './prefix-list-form';
import type { PrefixListAddressFamily } from './prefix-lists-api';
import { useCreatePrefixList } from './prefix-lists-queries';
import { PrefixListNameField } from './PrefixListNameField';

const DEFAULT_MAX_ENTRIES = '10';
const FAMILY_ITEMS: Array<{ value: PrefixListAddressFamily; label: string }> = [
  { value: 'IPv4', label: 'IPv4' },
  { value: 'IPv6', label: 'IPv6' },
];

export function CreatePrefixListPage() {
  const [name, setName] = useState('');
  const [maxEntries, setMaxEntries] = useState(DEFAULT_MAX_ENTRIES);
  const [addressFamily, setAddressFamily] = useState<PrefixListAddressFamily>('IPv4');
  const [entries, setEntries] = useState<EntryDraft[]>([]);
  const nameError = validateName(name);
  const maxEntriesError = validateMaxEntries(maxEntries, entries.length);
  const entryErrors = validateEntries(entries, addressFamily);
  const isValid = !nameError && !maxEntriesError && !hasEntryErrors(entryErrors);

  return (
    <CreateResourceForm
      resourceType="prefix list"
      description="A managed prefix list is a set of CIDR blocks that route tables and security groups can use as one entry."
      paths={prefixListPaths}
      creation={useCreatePrefixList()}
      toSettings={() =>
        isValid
          ? {
              name: name.trim(),
              addressFamily,
              maxEntries: Number(maxEntries),
              entries: toEntries(entries, addressFamily),
            }
          : null
      }
      getId={(list) => list.prefixListId}
      renderSections={(showErrors) => (
        <EntriesEditor
          entries={entries}
          addressFamily={addressFamily}
          maxEntries={Math.min(Number(maxEntries) || 0, MAX_ENTRY_CHANGES)}
          errors={showErrors ? entryErrors : undefined}
          onChange={setEntries}
        />
      )}
    >
      {(showErrors) => [
        <PrefixListNameField
          key="name"
          name={name}
          errorText={showErrors ? nameError : undefined}
          onChange={setName}
        />,
        <FormField
          key="max-entries"
          label="Max entries"
          description="The number of entries the list can have, from 1 to 1000. You can resize the list later."
          errorText={showErrors ? maxEntriesError : undefined}
        >
          <Input
            value={maxEntries}
            inputMode="numeric"
            onChange={({ detail }) => setMaxEntries(detail.value)}
          />
        </FormField>,
        <FormField
          key="family"
          label="Address family"
          description="The type of the CIDR blocks. You cannot change it later."
        >
          <RadioGroup
            value={addressFamily}
            items={FAMILY_ITEMS}
            onChange={({ detail }) => setAddressFamily(detail.value as PrefixListAddressFamily)}
          />
        </FormField>,
      ]}
    </CreateResourceForm>
  );
}
