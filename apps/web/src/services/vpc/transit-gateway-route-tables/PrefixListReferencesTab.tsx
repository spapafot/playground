import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import type { ResourceQuery } from '../../../components/ResourceTable';
import { ActionDialog } from '../components/ActionDialog';
import { UNCHANGED } from '../components/changed-values';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { EntriesTable } from '../components/EntriesTable';
import { LookupSelect } from '../components/LookupSelect';
import { ResourceLink } from '../components/network-links';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { usePrefixLists } from '../prefix-lists/prefix-lists-queries';
import { formatIdWithName } from '../vpc-format';
import { prefixListPaths } from '../vpc-paths';
import { attachmentColumns } from './entry-columns';
import {
  type PrefixListReference,
  type PrefixListReferenceInput,
  routeTablesApi,
  type TransitGatewayRouteTableDetail,
} from './route-tables-api';
import { useRouteTableEntryChange } from './route-tables-queries';
import { isTargetMissing, NEW_TARGET, TargetFields, toTarget } from './TargetFields';

const PREFIX_LIST_CONTROL_ID = 'reference-prefix-list';

const formatType = ({ attachment }: PrefixListReference) => (attachment ? 'Active' : 'Blackhole');

const COLUMNS: TableProps.ColumnDefinition<PrefixListReference>[] = [
  {
    id: 'prefixListId',
    header: 'Prefix list ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: (reference) => <ResourceLink paths={prefixListPaths} id={reference.prefixListId} />,
    sortingField: 'prefixListId',
    isRowHeader: true,
  },
  { id: 'type', header: 'Type', cell: formatType },
  ...attachmentColumns<PrefixListReference>((reference) => reference.attachment),
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: (reference) => <VpcStateIndicator state={reference.state} />,
    sortingField: 'state',
  },
];

interface DialogProps {
  routeTable: TransitGatewayRouteTableDetail;
  onDismiss: () => void;
}

interface ReferenceDialogProps extends DialogProps {
  reference: PrefixListReference;
}

function CreateDialog({ routeTable, onDismiss }: DialogProps) {
  const { routeTableId, transitGatewayId, prefixListReferences } = routeTable;
  const prefixLists = usePrefixLists();
  const [prefixListId, setPrefixListId] = useState<string | null>(null);
  const [target, setTarget] = useState(NEW_TARGET);
  const referenced = new Set(prefixListReferences.map((reference) => reference.prefixListId));
  return (
    <ActionDialog
      title="Create prefix list reference"
      confirmLabel="Create prefix list reference"
      action={useRouteTableEntryChange((input: PrefixListReferenceInput) =>
        routeTablesApi.createReference(routeTableId, input),
      )}
      toInput={() =>
        prefixListId && !isTargetMissing(target) ? { prefixListId, target: toTarget(target) } : null
      }
      successText={`The reference to ${prefixListId} was created.`}
      failureHeader="Failed to create the prefix list reference"
      onDismiss={onDismiss}
    >
      {(showErrors) => (
        <SpaceBetween size="l">
          <FormField
            label="Prefix list ID"
            controlId={PREFIX_LIST_CONTROL_ID}
            errorText={showErrors && !prefixListId ? 'Select a prefix list.' : undefined}
          >
            <LookupSelect
              controlId={PREFIX_LIST_CONTROL_ID}
              lookup={prefixLists}
              options={(prefixLists.data ?? [])
                .filter(
                  ({ isAwsManaged, prefixListId: id }) => !isAwsManaged && !referenced.has(id),
                )
                .map(({ prefixListId: id, name }) => ({
                  value: id,
                  label: formatIdWithName(id, name),
                }))}
              selectedValue={prefixListId}
              onChange={setPrefixListId}
              resourceLabel="prefix lists"
              placeholder="Select a prefix list"
              empty="No prefix lists of your own without a reference"
            />
          </FormField>
          <TargetFields
            transitGatewayId={transitGatewayId}
            draft={target}
            showErrors={showErrors}
            onChange={setTarget}
          />
        </SpaceBetween>
      )}
    </ActionDialog>
  );
}

function ModifyDialog({ routeTable, reference, onDismiss }: ReferenceDialogProps) {
  const { prefixListId, attachment } = reference;
  const [opened] = useState({
    isBlackhole: attachment === null,
    attachmentId: attachment?.attachmentId ?? null,
  });
  const [target, setTarget] = useState(opened);

  function toInput() {
    if (isTargetMissing(target)) return null;
    const isSame = toTarget(target) === toTarget(opened);
    return isSame ? UNCHANGED : { prefixListId, target: toTarget(target) };
  }

  return (
    <ActionDialog
      title="Modify prefix list reference"
      confirmLabel="Modify prefix list reference"
      action={useRouteTableEntryChange((input: PrefixListReferenceInput) =>
        routeTablesApi.updateReference(routeTable.routeTableId, input),
      )}
      toInput={toInput}
      successText={`The reference to ${prefixListId} was modified.`}
      failureHeader="Failed to modify the prefix list reference"
      onDismiss={onDismiss}
    >
      {(showErrors) => (
        <SpaceBetween size="l">
          <FormField label="Prefix list ID">{prefixListId}</FormField>
          <TargetFields
            transitGatewayId={routeTable.transitGatewayId}
            draft={target}
            showErrors={showErrors}
            onChange={setTarget}
          />
        </SpaceBetween>
      )}
    </ActionDialog>
  );
}

function DeleteDialog({ routeTable, reference, onDismiss }: ReferenceDialogProps) {
  const { prefixListId } = reference;
  return (
    <ActionDialog
      title="Delete prefix list reference"
      confirmLabel="Delete prefix list reference"
      action={useRouteTableEntryChange((id: string) =>
        routeTablesApi.deleteReference(routeTable.routeTableId, id),
      )}
      toInput={() => prefixListId}
      successText={`The reference to ${prefixListId} was deleted.`}
      failureHeader="Failed to delete the prefix list reference"
      onDismiss={onDismiss}
    >
      <Box>
        Delete the reference to {prefixListId}? The route table no longer has routes for its CIDR
        blocks. The prefix list stays.
      </Box>
    </ActionDialog>
  );
}

interface PrefixListReferencesTabProps {
  routeTable: TransitGatewayRouteTableDetail;
  query: ResourceQuery<PrefixListReference>;
}

/** The "Prefix list references" tab: routes for all blocks of a managed prefix list. */
export function PrefixListReferencesTab({ routeTable, query }: PrefixListReferencesTabProps) {
  return (
    <EntriesTable
      title="Prefix list references"
      query={query}
      columns={COLUMNS}
      getKey={(reference) => reference.prefixListId}
      getTexts={(reference) => [
        reference.prefixListId,
        formatType(reference),
        reference.attachment?.attachmentId,
        reference.attachment?.resourceId,
      ]}
      emptyDescription="No managed prefix list is a destination of this route table."
      creation={{
        label: 'Create prefix list reference',
        renderDialog: (close) => <CreateDialog routeTable={routeTable} onDismiss={close} />,
      }}
      actions={[
        {
          id: 'modify',
          text: 'Modify reference',
          renderDialog: (reference, close) => (
            <ModifyDialog routeTable={routeTable} reference={reference} onDismiss={close} />
          ),
        },
        {
          id: 'delete',
          text: 'Delete reference',
          renderDialog: (reference, close) => (
            <DeleteDialog routeTable={routeTable} reference={reference} onDismiss={close} />
          ),
        },
      ]}
    />
  );
}
