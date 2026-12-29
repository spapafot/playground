import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications } from '../../../shell/notifications';
import { useSplitPanel, useSplitPanelOpenFromStart } from '../../../shell/split-panel';
import { ProtectRecordsModal, UnprotectRecordsModal } from '../protections/ProtectionModals';
import { route53Paths } from '../route53-paths';
import { useRecords } from '../route53-queries';
import type { DnsRecord, HostedZone, RecordProtection } from '../route53-types';
import { useRecordProtections } from '../zone-features-queries';
import { DeleteRecordsModal } from './DeleteRecordsModal';
import { EditRecordPanel } from './EditRecordPanel';
import { RecordDetailsPanel } from './RecordDetailsPanel';
import { isZoneRecord, protectionKeyOf, recordKey } from './record-names';
import { type RecordRow, toRecordRows } from './record-rows';
import { RecordsTable } from './RecordsTable';

const PANEL_SHARE = 0.25;
const ZONE_RECORD_REASON = 'The NS and SOA records of the hosted zone itself cannot be deleted.';
const TRAFFIC_POLICY_REASON = 'A traffic policy made this record.';

type OpenDialog =
  | { kind: 'delete'; rows: RecordRow[] }
  | { kind: 'protect' | 'unprotect'; keys: Pick<RecordProtection, 'recordName' | 'recordType'>[] };

/** The records of a policy have one protection, so each name and type counts once. */
function toProtectionKeys(rows: readonly RecordRow[]) {
  return [
    ...new Map(
      rows.map(({ record }) => [
        protectionKeyOf(record),
        { recordName: record.name, recordType: record.type },
      ]),
    ).values(),
  ];
}

interface RecordsTabProps {
  zone: HostedZone;
  /** Says whether the open edit has input that is not saved. Keep it the same function. */
  onEditTouched: (isTouched: boolean) => void;
}

export function RecordsTab({ zone, onEditTouched }: RecordsTabProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const records = useRecords(zone.id);
  const protections = useRecordProtections(zone.id);
  const [selectedKeys, setSelectedKeys] = useState<readonly string[]>([]);
  const [editedRecord, setEditedRecord] = useState<DnsRecord | null>(null);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const isEditTouched = useRef(false);
  const onTouched = useCallback(
    (isTouched: boolean) => {
      isEditTouched.current = isTouched;
      onEditTouched(isTouched);
    },
    [onEditTouched],
  );

  // The current rows: a row from the moment of the click would show old values after a refresh
  const selectedRows = toRecordRows(records.data ?? [], protections.data).filter((row) =>
    selectedKeys.includes(row.key),
  );
  const selected = selectedRows.length === 1 ? selectedRows[0] : undefined;
  const hasSelection = selectedRows.length > 0;
  const hasZoneRecord = selectedRows.some((row) => isZoneRecord(row.record, zone));

  const isManaged = selected?.record.trafficPolicyInstanceId != null;

  function closeEdit(): void {
    onTouched(false);
    setEditedRecord(null);
  }

  function selectRows(rows: RecordRow[]): void {
    if (editedRecord && isEditTouched.current) {
      notify({
        type: 'info',
        id: 'route53-unsaved-record',
        content: 'Save or cancel the record that you are editing before you select another one.',
      });
      // The message is about a form that a closed panel hides
      splitPanel.setOpen(true);
      return;
    }
    closeEdit();
    setSelectedKeys(rows.map((row) => row.key));
    splitPanel.setOpen(true);
  }

  function panelContent() {
    if (editedRecord) {
      return (
        <EditRecordPanel
          key={recordKey(editedRecord)}
          zone={zone}
          record={editedRecord}
          onTouched={onTouched}
          onCancel={closeEdit}
          onSaved={(record) => {
            closeEdit();
            // Another name, type or record ID is another record, which stays selected
            setSelectedKeys([recordKey(record)]);
          }}
        />
      );
    }
    if (selected) {
      return (
        <SpaceBetween size="m">
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={isManaged}
              disabledReason={isManaged ? TRAFFIC_POLICY_REASON : undefined}
              onClick={() => setEditedRecord(selected.record)}
            >
              Edit record
            </Button>
            {selected.isProtected ? (
              <Button
                onClick={() => setDialog({ kind: 'unprotect', keys: toProtectionKeys([selected]) })}
              >
                Remove record protection
              </Button>
            ) : (
              <Button
                onClick={() => setDialog({ kind: 'protect', keys: toProtectionKeys([selected]) })}
              >
                Add record protection
              </Button>
            )}
          </SpaceBetween>
          <RecordDetailsPanel row={selected} />
        </SpaceBetween>
      );
    }
    return (
      <Box>
        {hasSelection
          ? 'Select one record to see its details'
          : 'Select a record to see its details'}
      </Box>
    );
  }

  const splitPanel = useSplitPanel({
    header: editedRecord
      ? 'Edit record'
      : selected
        ? 'Record details'
        : `${selectedRows.length} records selected`,
    content: panelContent(),
    position: 'side',
    size: PANEL_SHARE,
  });
  useSplitPanelOpenFromStart();

  return (
    <>
      <RecordsTable
        zoneId={zone.id}
        title="Records"
        selection={{ selectedRows, selectRows }}
        actions={[
          <ButtonDropdown
            key="protection"
            disabled={!hasSelection}
            items={[
              {
                id: 'protect',
                text: 'Add record protection',
                disabled: selectedRows.every((row) => row.isProtected),
              },
              {
                id: 'unprotect',
                text: 'Remove record protection',
                disabled: !selectedRows.some((row) => row.isProtected),
              },
            ]}
            onItemClick={({ detail }) =>
              setDialog({
                kind: detail.id as 'protect' | 'unprotect',
                keys: toProtectionKeys(
                  selectedRows.filter((row) => row.isProtected === (detail.id === 'unprotect')),
                ),
              })
            }
          >
            Manage record protection
          </ButtonDropdown>,
          <Button
            key="delete"
            disabled={!hasSelection || hasZoneRecord}
            disabledReason={hasZoneRecord ? ZONE_RECORD_REASON : undefined}
            onClick={() => setDialog({ kind: 'delete', rows: selectedRows })}
          >
            Delete record
          </Button>,
          <Button key="import" onClick={() => navigate(route53Paths.importZoneFile(zone.id))}>
            Import zone file
          </Button>,
          <Button
            key="create"
            variant="primary"
            onClick={() => navigate(route53Paths.createRecord(zone.id))}
          >
            Create record
          </Button>,
        ]}
      />
      {dialog?.kind === 'delete' && (
        <DeleteRecordsModal
          zone={zone}
          rows={dialog.rows}
          onDismiss={() => setDialog(null)}
          onDeleted={() => {
            closeEdit();
            setSelectedKeys([]);
          }}
        />
      )}
      {dialog?.kind === 'protect' && (
        <ProtectRecordsModal
          zoneId={zone.id}
          keys={dialog.keys}
          onDismiss={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'unprotect' && (
        <UnprotectRecordsModal
          zoneId={zone.id}
          keys={dialog.keys}
          onDismiss={() => setDialog(null)}
        />
      )}
    </>
  );
}
