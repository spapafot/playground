import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { DeleteDialog } from '../components/DeleteDialog';
import { PanelTable } from '../components/PanelTable';
import { SCOPE_LABELS } from '../waf-labels';
import { wafKeyText } from '../waf-paths';
import { useDeleteWafResource } from '../waf-queries';
import type { WafKey, WafResource } from '../waf-types';
import type { SetKind } from './set-kinds';
import { useSets } from './set-queries';

const toColumnDefinitions = ({ paths }: SetKind): TableProps.ColumnDefinition<WafResource>[] => [
  {
    id: 'name',
    header: 'Name',
    cell: (set) => <RouterLink href={paths.set(set)}>{set.name}</RouterLink>,
    sortingComparator: (first, second) => first.name.localeCompare(second.name),
    isRowHeader: true,
    width: 240,
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => description ?? EMPTY_VALUE,
    sortingField: 'description',
    width: 240,
  },
  {
    id: 'arn',
    header: 'ARN',
    cell: ({ arn }) => <CopyableValue label="ARN" value={arn} />,
    sortingField: 'arn',
    width: 320,
  },
  {
    id: 'scope',
    header: 'Scope',
    cell: ({ scope }) => SCOPE_LABELS[scope],
    sortingField: 'scope',
    width: 170,
  },
  {
    id: 'id',
    header: 'Id',
    cell: ({ id }) => <CopyableValue label="Id" value={id} />,
    sortingField: 'id',
    width: 320,
  },
];

/** The list of IP sets or regex pattern sets. */
export function SetsPage({ kind }: { kind: SetKind }) {
  const { texts, paths } = kind;
  // The table finds the sorted column by its comparator, which must stay the same one
  const columnDefinitions = useMemo(() => toColumnDefinitions(kind), [kind]);
  const navigate = useNavigate();
  const query = useSets(kind);
  const deletion = useDeleteWafResource(kind.collection);
  const [selectedKey, setSelectedKey] = useState<WafKey | null>(null);
  const [deletedKey, setDeletedKey] = useState<WafKey | null>(null);
  const selected = query.data?.find(
    (set) => selectedKey !== null && wafKeyText(set) === wafKeyText(selectedKey),
  );

  function openDeleteDialog(): void {
    deletion.reset();
    setDeletedKey(selected ?? null);
  }

  return (
    <SpaceBetween size="l">
      <Header variant="h1" description={texts.listDescription}>
        {texts.listHeading}
      </Header>
      <PanelTable
        title={texts.tableTitle}
        resourceLabel={`${kind.label}s`}
        query={query}
        columnDefinitions={columnDefinitions}
        filteringPlaceholder={`Search ${kind.label}s`}
        selected={selected}
        onSelect={setSelectedKey}
        emptyAction={<Button onClick={() => navigate(paths.create)}>{texts.createInList}</Button>}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => selected && navigate(paths.edit(selected))}>
              Edit
            </Button>
            <Button disabled={!selected} onClick={openDeleteDialog}>
              Delete
            </Button>
            <Button variant="primary" onClick={() => navigate(paths.create)}>
              {texts.createInList}
            </Button>
          </SpaceBetween>
        }
      />
      {deletedKey && (
        <DeleteDialog
          resourceType={kind.label}
          name={deletedKey.name}
          deletion={deletion}
          variables={deletedKey}
          onDismiss={() => setDeletedKey(null)}
        />
      )}
    </SpaceBetween>
  );
}
