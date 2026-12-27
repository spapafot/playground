import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { EmptyState } from '../../../components/EmptyState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatRecordType } from './dns-record-form';
import { DnsRecordModal } from './DnsRecordModal';
import { userRecords, zoneNameServers } from './domains-format';
import { useDeleteDomainEntry } from './domains-queries';
import type { DomainEntrySummary, DomainSummary } from './domains-types';

type OpenModal =
  | { kind: 'add' }
  | { kind: 'edit'; entry: DomainEntrySummary }
  | { kind: 'delete'; entry: DomainEntrySummary }
  | null;

function DeleteRecordModal({
  zoneName,
  entry,
  onDismiss,
}: {
  zoneName: string;
  entry: DomainEntrySummary;
  onDismiss: () => void;
}) {
  const deleteEntry = useDeleteDomainEntry(zoneName);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const label = `${formatRecordType(entry.type)} ${entry.name}`;

  function confirm(): void {
    deleteEntry.mutate(entry.id, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the ${label}.` });
        onDismiss();
      },
      onError: (error) => {
        reportError(error, `Failed to delete the ${label}`);
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      header="Delete record?"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={deleteEntry.isPending} onClick={confirm}>
                Delete
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      Delete the <strong>{label}</strong> that resolves to <strong>{entry.target}</strong>? This
      cannot be undone.
    </Modal>
  );
}

/**
 * DNS records (built without a capture): the zone's records with Add record, and Edit and Delete
 * on each row, and the name servers that the zone's registrar must point to.
 */
export function DnsRecordsTab({ domain }: { domain: DomainSummary }) {
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const records = userRecords(domain);
  const nameServers = zoneNameServers(domain);
  const addButton = (
    <Button variant="primary" onClick={() => setOpenModal({ kind: 'add' })}>
      Add record
    </Button>
  );

  return (
    <SpaceBetween size="l">
      <Table<DomainEntrySummary>
        items={records}
        trackBy="id"
        variant="container"
        ariaLabels={{ tableLabel: 'DNS records' }}
        header={
          <Header
            variant="h2"
            counter={`(${records.length})`}
            description="Records map names in this zone to IP addresses, domain names and Lightsail resources."
            actions={addButton}
          >
            DNS records
          </Header>
        }
        columnDefinitions={[
          {
            id: 'type',
            header: 'Record type',
            cell: (entry) => formatRecordType(entry.type),
          },
          { id: 'name', header: 'Record name', isRowHeader: true, cell: (entry) => entry.name },
          {
            id: 'target',
            header: 'Resolves to',
            cell: (entry) => (entry.isAlias ? `${entry.target} (alias)` : entry.target),
          },
          {
            id: 'actions',
            header: 'Actions',
            cell: (entry) => (
              <SpaceBetween direction="horizontal" size="xxs">
                <Button
                  variant="icon"
                  iconName="edit"
                  ariaLabel={`Edit ${formatRecordType(entry.type)} ${entry.name}`}
                  onClick={() => setOpenModal({ kind: 'edit', entry })}
                />
                <Button
                  variant="icon"
                  iconName="remove"
                  ariaLabel={`Delete ${formatRecordType(entry.type)} ${entry.name}`}
                  onClick={() => setOpenModal({ kind: 'delete', entry })}
                />
              </SpaceBetween>
            ),
          },
        ]}
        empty={
          <EmptyState
            title="No records"
            description="Add a record to map a name in this zone."
            action={<Button onClick={() => setOpenModal({ kind: 'add' })}>Add record</Button>}
          />
        }
      />
      {nameServers.length > 0 && (
        <Container
          header={
            <Header
              variant="h2"
              description="Point your domain to these name servers at the registrar where you registered it."
            >
              Name servers
            </Header>
          }
        >
          {nameServers.map((nameServer) => (
            <Box key={nameServer}>{nameServer}</Box>
          ))}
        </Container>
      )}
      {openModal?.kind === 'add' && (
        <DnsRecordModal domain={domain} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal?.kind === 'edit' && (
        <DnsRecordModal
          domain={domain}
          entryId={openModal.entry.id}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteRecordModal
          zoneName={domain.name}
          entry={openModal.entry}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </SpaceBetween>
  );
}
