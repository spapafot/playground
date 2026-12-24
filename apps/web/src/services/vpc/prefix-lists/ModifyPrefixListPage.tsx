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
  PrefixListContents,
  PrefixListSummary,
  UpdatePrefixListInput,
} from './prefix-lists-api';
import { usePrefixList, usePrefixListContents, useUpdatePrefixList } from './prefix-lists-queries';
import { PrefixListNameField } from './PrefixListNameField';

interface ModifyPrefixListFormProps {
  list: PrefixListSummary;
  contents: PrefixListContents;
}

function ModifyPrefixListForm({ list, contents }: ModifyPrefixListFormProps) {
  const { prefixListId } = list;
  const addressFamily: PrefixListAddressFamily = list.addressFamily === 'IPv6' ? 'IPv6' : 'IPv4';
  const [opened] = useState(() => ({
    name: list.name ?? '',
    entries: toEntries(toEntryDrafts(contents.entries), addressFamily),
    // Of the entries, not of the details: those can be loaded again without the entries
    version: contents.version ?? 1,
  }));
  const [name, setName] = useState(opened.name);
  const [drafts, setDrafts] = useState(() => toEntryDrafts(contents.entries));
  const nameError = validateName(name);
  const entryErrors = validateEntries(drafts, addressFamily);

  function toInput(): UpdatePrefixListInput | Unchanged | null {
    if (nameError || hasEntryErrors(entryErrors)) return null;
    const next = { name: name.trim(), entries: toEntries(drafts, addressFamily) };
    const { entries: changedEntries, ...changes } = changedValues<typeof next>(opened, next);
    return orUnchanged({
      ...changes,
      ...(changedEntries && { contents: { entries: changedEntries, version: opened.version } }),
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
  const contents = usePrefixListContents(prefixListId);
  return (
    <ResourceDetailLayout
      id={prefixListId}
      heading={MODIFY_TITLE}
      resourceType="prefix list"
      query={{
        data: prefixList.data &&
          contents.data && { list: prefixList.data, contents: contents.data },
        error: prefixList.error ?? contents.error,
        isPending: prefixList.isPending || contents.isPending,
        refetch: () => Promise.all([prefixList.refetch(), contents.refetch()]),
      }}
      listHref={prefixListPaths.list}
      listTitle="Managed prefix lists"
    >
      {(loaded) =>
        loaded.list.isAwsManaged ? (
          <Alert type="info">AWS manages this prefix list. You cannot change it.</Alert>
        ) : (
          <ModifyPrefixListForm list={loaded.list} contents={loaded.contents} />
        )
      }
    </ResourceDetailLayout>
  );
}
