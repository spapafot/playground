import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatDateTime } from '../../../utils/format';
import type { Dnssec, HostedZoneDetail, KeySigningKey } from '../route53-types';
import { FeatureStatus } from '../zone/FeatureStatus';
import { useDnssec } from '../zone-features-queries';
import {
  ChangeKskStatusModal,
  CreateKskModal,
  DeleteKskModal,
  DisableSigningModal,
  EnableSigningModal,
  KskDetailsModal,
} from './DnssecModals';

const TITLE = 'DNSSEC signing';
const KEYS_TITLE = 'Key-signing keys (KSKs)';

type KskAction = 'details' | 'status' | 'delete';
type Dialog =
  | { kind: 'enable' | 'create'; keySigningKeys: KeySigningKey[] }
  | { kind: 'disable' }
  | { kind: KskAction; keySigningKey: KeySigningKey };

/** Route 53 lets a key go in one order: signing off, key inactive, key deleted. */
function toActionItems(
  { status, keySigningKeys }: Dnssec,
  selected: KeySigningKey | undefined,
): ButtonDropdownProps.Items {
  const isActive = selected?.status === 'ACTIVE';
  const isLastActive =
    isActive && keySigningKeys.filter((key) => key.status === 'ACTIVE').length === 1;
  const isNeeded = isLastActive && status !== 'NOT_SIGNING';
  return [
    {
      id: 'status' satisfies KskAction,
      text: isActive ? 'Deactivate KSK' : 'Activate KSK',
      disabled: isNeeded,
      disabledReason: isNeeded
        ? 'This is the only active KSK. Disable DNSSEC signing first.'
        : undefined,
    },
    {
      id: 'delete' satisfies KskAction,
      text: 'Delete KSK',
      disabled: isActive,
      disabledReason: isActive ? 'Deactivate the KSK first.' : undefined,
    },
  ];
}

interface KeysTableProps {
  dnssec: Dnssec;
  onCreate: () => void;
  onAction: (action: KskAction, key: KeySigningKey) => void;
}

function KeysTable({ dnssec, onCreate, onAction }: KeysTableProps) {
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [isAdvanced, setIsAdvanced] = useState(false);
  const selected = dnssec.keySigningKeys.find(({ name }) => name === selectedName);
  return (
    <Table
      items={dnssec.keySigningKeys}
      trackBy="name"
      selectionType="single"
      selectedItems={selected ? [selected] : []}
      onSelectionChange={({ detail }) => setSelectedName(detail.selectedItems[0]?.name ?? null)}
      ariaLabels={{
        tableLabel: KEYS_TITLE,
        selectionGroupLabel: 'KSK selection',
        itemSelectionLabel: (_selection, { name }) => `Select ${name}`,
      }}
      header={
        <Header
          info={<InfoLink topic={KEYS_TITLE} />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={!selected}
                onClick={() => selected && onAction('details', selected)}
              >
                View details
              </Button>
              {isAdvanced && (
                <ButtonDropdown
                  disabled={!selected}
                  items={toActionItems(dnssec, selected)}
                  onItemClick={({ detail }) =>
                    selected && onAction(detail.id as KskAction, selected)
                  }
                >
                  Actions
                </ButtonDropdown>
              )}
              {isAdvanced && <Button onClick={onCreate}>Create KSK</Button>}
              <Button onClick={() => setIsAdvanced(!isAdvanced)}>
                {isAdvanced ? 'Switch to basic view' : 'Switch to advanced view'}
              </Button>
            </SpaceBetween>
          }
        >
          {KEYS_TITLE}
        </Header>
      }
      empty={<EmptyState title="No key-signing keys" description="No key-signing keys created." />}
      columnDefinitions={[
        { id: 'name', header: 'Name', cell: ({ name }) => name, isRowHeader: true },
        { id: 'status', header: 'Status', cell: ({ status }) => <FeatureStatus status={status} /> },
        {
          id: 'created',
          header: 'Creation date',
          cell: ({ createdAt }) => formatDateTime(createdAt),
        },
      ]}
    />
  );
}

function SigningNote({ dnssec }: { dnssec: Dnssec }) {
  if (dnssec.status === 'NOT_SIGNING') {
    return (
      <Alert type="info" header="You have not enabled DNSSEC signing for this hosted zone">
        To enable DNSSEC signing and have Route 53 create a key-signing key (KSK) for you, choose
        Enable DNSSEC signing. Next, you must establish a DNSSEC chain of trust for your hosted
        zone. You&apos;ll complete this step after you enable DNSSEC signing.
      </Alert>
    );
  }
  return (
    <Alert type="info" header="Establish a chain of trust">
      The parent zone needs a DS record with the details of an active KSK. The emulator keeps the
      keys and the setting, but its answers carry no signatures.
    </Alert>
  );
}

export function DnssecTab({ zone }: { zone: HostedZoneDetail }) {
  const { data: dnssec, error, isPending, refetch } = useDnssec(zone.id);
  // The dialogs keep the keys as they were: the refreshed tab drops a deleted one
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="DNSSEC signing"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading DNSSEC signing" />;

  const { status, statusMessage, keySigningKeys } = dnssec;
  const activeKey = keySigningKeys.find((key) => key.status === 'ACTIVE');
  const isSigning = status !== 'NOT_SIGNING';
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic={TITLE} />}
            actions={
              isSigning ? (
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    disabled={!activeKey}
                    onClick={() =>
                      activeKey && setDialog({ kind: 'details', keySigningKey: activeKey })
                    }
                  >
                    View information to create DS record
                  </Button>
                  <Button onClick={() => setDialog({ kind: 'disable' })}>
                    Disable DNSSEC signing
                  </Button>
                </SpaceBetween>
              ) : (
                <Button onClick={() => setDialog({ kind: 'enable', keySigningKeys })}>
                  Enable DNSSEC signing
                </Button>
              )
            }
          >
            {TITLE}
          </Header>
        }
      >
        <SpaceBetween size="m">
          <KeyValuePairs
            columns={1}
            items={[
              { label: 'DNSSEC signing status', value: <FeatureStatus status={status} /> },
              ...(statusMessage ? [{ label: 'Status message', value: statusMessage }] : []),
            ]}
          />
          <SigningNote dnssec={dnssec} />
        </SpaceBetween>
      </Container>
      <KeysTable
        dnssec={dnssec}
        onCreate={() => setDialog({ kind: 'create', keySigningKeys })}
        onAction={(kind, keySigningKey) => setDialog({ kind, keySigningKey })}
      />
      {dialog?.kind === 'enable' && (
        <EnableSigningModal zone={zone} keySigningKeys={dialog.keySigningKeys} onDismiss={close} />
      )}
      {dialog?.kind === 'create' && (
        <CreateKskModal zone={zone} keySigningKeys={dialog.keySigningKeys} onDismiss={close} />
      )}
      {dialog?.kind === 'disable' && <DisableSigningModal zone={zone} onDismiss={close} />}
      {dialog?.kind === 'details' && (
        <KskDetailsModal zone={zone} keySigningKey={dialog.keySigningKey} onDismiss={close} />
      )}
      {dialog?.kind === 'status' && (
        <ChangeKskStatusModal zone={zone} keySigningKey={dialog.keySigningKey} onDismiss={close} />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteKskModal zone={zone} keySigningKey={dialog.keySigningKey} onDismiss={close} />
      )}
    </SpaceBetween>
  );
}
