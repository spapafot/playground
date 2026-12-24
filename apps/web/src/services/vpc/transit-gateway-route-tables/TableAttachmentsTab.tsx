import Box from '@cloudscape-design/components/box';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import type { ResourceQuery } from '../../../components/ResourceTable';
import { ActionDialog } from '../components/ActionDialog';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { EntriesTable } from '../components/EntriesTable';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { AttachmentField } from './AttachmentField';
import { attachmentColumns } from './entry-columns';
import {
  type AttachmentListKind,
  routeTablesApi,
  type TableAttachment,
  type TransitGatewayRouteTableDetail,
} from './route-tables-api';
import { useRouteTableEntryChange } from './route-tables-queries';

interface KindTexts {
  title: string;
  singular: string;
  emptyDescription: string;
  /** What the picker says when no attachment is left. */
  noneLeft: string;
  deletion: string;
}

const TEXTS: Readonly<Record<AttachmentListKind, KindTexts>> = {
  associations: {
    title: 'Associations',
    singular: 'association',
    emptyDescription: 'No attachment uses this route table for its traffic.',
    noneLeft: 'No attachments without an association',
    deletion: 'The traffic from the attachment is not routed until it has another association.',
  },
  propagations: {
    title: 'Propagations',
    singular: 'propagation',
    emptyDescription: 'No attachment adds its routes to this route table.',
    noneLeft: 'No attachments without a propagation to this route table',
    deletion: 'The routes of the attachment leave this route table.',
  },
};

const COLUMNS: TableProps.ColumnDefinition<TableAttachment>[] = [
  ...attachmentColumns<TableAttachment>((entry) => entry),
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: (entry) => <VpcStateIndicator state={entry.state} />,
    sortingField: 'state',
  },
];

interface DialogProps {
  kind: AttachmentListKind;
  routeTable: TransitGatewayRouteTableDetail;
  onDismiss: () => void;
}

function CreateDialog({ kind, routeTable, onDismiss }: DialogProps) {
  const { routeTableId, transitGatewayId } = routeTable;
  const { singular, noneLeft } = TEXTS[kind];
  const [attachmentId, setAttachmentId] = useState<string | null>(null);
  const taken = new Set(routeTable[kind].map((entry) => entry.attachmentId));
  return (
    <ActionDialog
      title={`Create ${singular}`}
      confirmLabel={`Create ${singular}`}
      action={useRouteTableEntryChange((id: string) =>
        routeTablesApi.addAttachment(routeTableId, kind, id),
      )}
      toInput={() => attachmentId}
      successText={`The ${singular} of ${attachmentId} was created.`}
      failureHeader={`Failed to create the ${singular}`}
      onDismiss={onDismiss}
    >
      {(showErrors) => (
        <AttachmentField
          transitGatewayId={transitGatewayId}
          attachmentId={attachmentId}
          showErrors={showErrors}
          onChange={setAttachmentId}
          // An attachment has one association, but propagates to any number of tables
          isOffered={(attachment) =>
            kind === 'associations'
              ? attachment.associationRouteTableId === null
              : !taken.has(attachment.attachmentId)
          }
          empty={noneLeft}
        />
      )}
    </ActionDialog>
  );
}

function DeleteDialog({
  kind,
  routeTable,
  entry,
  onDismiss,
}: DialogProps & { entry: TableAttachment }) {
  const { singular, deletion } = TEXTS[kind];
  const { attachmentId } = entry;
  return (
    <ActionDialog
      title={`Delete ${singular}`}
      confirmLabel={`Delete ${singular}`}
      action={useRouteTableEntryChange((id: string) =>
        routeTablesApi.removeAttachment(routeTable.routeTableId, kind, id),
      )}
      toInput={() => attachmentId}
      successText={`The ${singular} of ${attachmentId} was deleted.`}
      failureHeader={`Failed to delete the ${singular}`}
      onDismiss={onDismiss}
    >
      <Box>
        Delete the {singular} of {attachmentId}? {deletion}
      </Box>
    </ActionDialog>
  );
}

interface TableAttachmentsTabProps {
  kind: AttachmentListKind;
  routeTable: TransitGatewayRouteTableDetail;
  query: ResourceQuery<TableAttachment>;
}

/** The "Associations" and the "Propagations" tab. */
export function TableAttachmentsTab({ kind, routeTable, query }: TableAttachmentsTabProps) {
  const { title, singular, emptyDescription } = TEXTS[kind];
  return (
    <EntriesTable
      title={title}
      query={query}
      columns={COLUMNS}
      getKey={(entry) => entry.attachmentId}
      getTexts={(entry) => [entry.attachmentId, entry.resourceId, entry.state]}
      emptyDescription={emptyDescription}
      creation={{
        label: `Create ${singular}`,
        renderDialog: (close) => (
          <CreateDialog kind={kind} routeTable={routeTable} onDismiss={close} />
        ),
      }}
      actions={[
        {
          id: 'delete',
          text: `Delete ${singular}`,
          getDisabledReason: ({ state }) =>
            state === 'associated' || state === 'enabled' ? undefined : 'It is still changing.',
          renderDialog: (entry, close) => (
            <DeleteDialog kind={kind} routeTable={routeTable} entry={entry} onDismiss={close} />
          ),
        },
      ]}
    />
  );
}
