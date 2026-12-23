import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { changedValues, orUnchanged, type Unchanged } from '../components/changed-values';
import { EditResourceForm } from '../components/EditResourceForm';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { prefixListPaths } from '../vpc-paths';
import { EntriesEditor } from './EntriesEditor';
import {
  hasEntryErrors,
  toEntries,
  toEntryDrafts,
  validateEntries,
  validateName,
} from './prefix-list-form';
import { MODIFY_TITLE } from './prefix-list-pages';
import type {
  PrefixListAddressFamily,
  PrefixListEntry,
  PrefixListSummary,
  UpdatePrefixListInput,
} from './prefix-lists-api';
import { usePrefixList, usePrefixListEntries, useUpdatePrefixList } from './prefix-lists-queries';
import { PrefixListNameField } from './PrefixListNameField';

interface ModifyPrefixListFormProps {
  list: PrefixListSummary;
  entries: readonly PrefixListEntry[];
}

function ModifyPrefixListForm({ list, entries }: ModifyPrefixListFormProps) {
  const { prefixListId } = list;
  const addressFamily: PrefixListAddressFamily = list.addressFamily === 'IPv6' ? 'IPv6' : 'IPv4';
  const [opened] = useState(() => ({
    name: list.name ?? '',
    entries: toEntries(toEntryDrafts(entries), addressFamily),
  }));
  const [name, setName] = useState(opened.name);
  const [drafts, setDrafts] = useState(() => toEntryDrafts(entries));
  // The version of the entries on the page, so a change made meanwhile is not overwritten
  const [version] = useState(list.version ?? 1);
  const nameError = validateName(name);
  const entryErrors = validateEntries(drafts, addressFamily);

  function toInput(): UpdatePrefixListInput | Unchanged | null {
    if (nameError || hasEntryErrors(entryErrors)) return null;
    const next = { name: name.trim(), entries: toEntries(drafts, addressFamily) };
    const { entries: changedEntries, ...changes } = changedValues(opened, next);
    return orUnchanged({
      ...changes,
      ...(changedEntries && { contents: { entries: changedEntries, version } }),
    });
  }

  return (
    <EditResourceForm
      flashId={`vpc-modify-${prefixListId}`}
      update={useUpdatePrefixList(prefixListId)}
      toInput={toInput}
      successText={`Prefix list ${prefixListId} was updated.`}
      failureHeader="Failed to update prefix list"
      returnPath={prefixListPaths.details(prefixListId)}
    >
      {(showErrors) => [
        <Container key="name" header={<Header variant="h2">Prefix list settings</Header>}>
          <PrefixListNameField
            name={name}
            errorText={showErrors ? nameError : undefined}
            onChange={setName}
          />
        </Container>,
        <EntriesEditor
          key="entries"
          entries={drafts}
          addressFamily={addressFamily}
          maxEntries={list.maxEntries ?? 0}
          errors={showErrors ? entryErrors : undefined}
          onChange={setDrafts}
        />,
      ]}
    </EditResourceForm>
  );
}

export function ModifyPrefixListPage() {
  const { prefixListId = '' } = useParams();
  const prefixList = usePrefixList(prefixListId);
  const entries = usePrefixListEntries(prefixListId);
  return (
    <ResourceDetailLayout
      id={prefixListId}
      heading={MODIFY_TITLE}
      resourceType="prefix list"
      query={{
        data: prefixList.data && entries.data && { list: prefixList.data, entries: entries.data },
        error: prefixList.error ?? entries.error,
        isPending: prefixList.isPending || entries.isPending,
        refetch: () => Promise.all([prefixList.refetch(), entries.refetch()]),
      }}
      listHref={prefixListPaths.list}
      listTitle="Managed prefix lists"
    >
      {(loaded) =>
        loaded.list.isAwsManaged ? (
          <Alert type="info">AWS manages this prefix list. You cannot change it.</Alert>
        ) : (
          <ModifyPrefixListForm list={loaded.list} entries={loaded.entries} />
        )
      }
    </ResourceDetailLayout>
  );
}
