import Box from '@cloudscape-design/components/box';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useCollection } from '@cloudscape-design/collection-hooks';

import { dialogFailure } from '../../../components/dialog-failure';
import { EmptyState } from '../../../components/EmptyState';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { matchCountText } from '../../../utils/match-count';
import { useDeleteRecords } from '../route53-queries';
import type { HostedZone } from '../route53-types';
import { recordLabel } from './record-names';
import type { RecordRow } from './record-rows';
import './records-table.css';

const PAGE_SIZE = 10;

interface DeleteRecordsModalProps {
  zone: Pick<HostedZone, 'id' | 'isPrivate'>;
  /** As they were when the dialog opened. */
  rows: RecordRow[];
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Mount it only while it is open, with the records in a state of its own. */
export function DeleteRecordsModal({ zone, rows, onDismiss, onDeleted }: DeleteRecordsModalProps) {
  const { notify } = useNotifications();
  const deletion = useDeleteRecords(zone.id);
  const isSingle = rows.length === 1;
  const { items, collectionProps, filterProps, filteredItemsCount, paginationProps } =
    useCollection(rows, {
      filtering: {
        fields: ['name', 'type', 'target', 'recordId'],
        noMatch: <EmptyState title="No matches" description="We can't find a match." />,
      },
      pagination: { pageSize: PAGE_SIZE },
    });

  function confirm(): void {
    deletion.mutate(
      rows.map((row) => row.record),
      {
        onSuccess: () => {
          const [first] = rows;
          notify({
            type: 'success',
            content:
              isSingle && first
                ? `The ${recordLabel(first.record)} was deleted.`
                : `${rows.length} records were deleted.`,
          });
          onDeleted();
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      size="large"
      header={isSingle ? 'Delete selected record?' : 'Delete selected records?'}
      saveLabel="Delete"
      saving={deletion.isPending}
      error={dialogFailure(
        deletion.error,
        isSingle ? 'Failed to delete record' : 'Failed to delete records',
      )}
      onSave={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box>
          Delete the {isSingle ? 'record' : 'records'} permanently? This action cannot be undone.
          Your domain might become unavailable{' '}
          {zone.isPrivate ? 'in the associated VPCs' : 'on the internet'}.
        </Box>
        <Table
          {...collectionProps}
          items={items}
          trackBy="key"
          variant="embedded"
          ariaLabels={{ tableLabel: 'Records to delete' }}
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Search"
              filteringAriaLabel="Search"
              countText={matchCountText(filteredItemsCount)}
            />
          }
          pagination={<Pagination {...paginationProps} />}
          columnDefinitions={[
            { id: 'name', header: 'Record name', cell: (row) => row.name, isRowHeader: true },
            { id: 'type', header: 'Type', cell: (row) => row.type },
            {
              id: 'target',
              header: 'Value/Route traffic to',
              cell: (row) => <div className="pg-r53-record-value">{row.target}</div>,
            },
            // The records of one policy have the same name and type
            ...(rows.some((row) => row.recordId)
              ? [
                  {
                    id: 'recordId',
                    header: 'Record ID',
                    cell: (row: RecordRow) => row.recordId || '-',
                  },
                ]
              : []),
          ]}
        />
      </SpaceBetween>
    </FormModal>
  );
}
