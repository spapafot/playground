import AttributeEditor, {
  type AttributeEditorProps,
} from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';

import { OptionalLabel } from '../components/OptionalLabel';
import { type EntryDraft, type EntryErrors } from './prefix-list-form';
import type { PrefixListAddressFamily } from './prefix-lists-api';

interface EntriesEditorProps {
  entries: readonly EntryDraft[];
  addressFamily: PrefixListAddressFamily;
  maxEntries: number;
  /** One per entry; left out before the first submit. */
  errors?: readonly EntryErrors[];
  onChange: (entries: EntryDraft[]) => void;
}

/** "Prefix list entries": a CIDR block and a description per row. */
export function EntriesEditor({
  entries,
  addressFamily,
  maxEntries,
  errors,
  onChange,
}: EntriesEditorProps) {
  const update = (index: number, changes: Partial<EntryDraft>) =>
    onChange(
      entries.map((entry, entryIndex) => (entryIndex === index ? { ...entry, ...changes } : entry)),
    );
  const definition: AttributeEditorProps.FieldDefinition<EntryDraft>[] = [
    {
      label: 'CIDR block',
      errorText: (_entry, index) => errors?.[index]?.cidr,
      control: (entry, index) => (
        <Input
          value={entry.cidr}
          placeholder={addressFamily === 'IPv6' ? '2001:db8::/32' : '10.0.0.0/16'}
          ariaLabel={`CIDR block of entry ${index + 1}`}
          onChange={({ detail }) => update(index, { cidr: detail.value })}
        />
      ),
    },
    {
      label: <OptionalLabel text="Description" />,
      errorText: (_entry, index) => errors?.[index]?.description,
      control: (entry, index) => (
        <Input
          value={entry.description}
          ariaLabel={`Description of entry ${index + 1}`}
          onChange={({ detail }) => update(index, { description: detail.value })}
        />
      ),
    },
  ];
  return (
    <Container
      header={
        <Header variant="h2" counter={`(${entries.length}/${maxEntries})`}>
          Prefix list entries
        </Header>
      }
    >
      <AttributeEditor
        items={entries}
        definition={definition}
        addButtonText="Add new entry"
        disableAddButton={entries.length >= maxEntries}
        additionalInfo={
          entries.length >= maxEntries ? 'The list has its maximum number of entries.' : undefined
        }
        removeButtonText="Remove"
        removeButtonAriaLabel={(entry) => `Remove entry ${entry.cidr}`}
        empty="The list has no entries."
        onAddButtonClick={() => onChange([...entries, { cidr: '', description: '' }])}
        onRemoveButtonClick={({ detail }) =>
          onChange(entries.filter((_entry, index) => index !== detail.itemIndex))
        }
      />
    </Container>
  );
}
