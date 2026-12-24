import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useReportError } from '../../../shell/notifications';
import { formatValue } from '../ec2-format';
import {
  type TrustStoreRevocation,
  trustStoresApi,
  type TrustStoreSummary,
} from './trust-stores-api';
import { useDownloadPemFile, useTrustStoreRevocations } from './trust-stores-queries';
import { AddRevocationModal, RemoveRevocationModal } from './TrustStoreParts';

const COLUMNS: TableProps.ColumnDefinition<TrustStoreRevocation>[] = [
  { id: 'id', header: 'Revocation ID', cell: (item) => item.revocationId, isRowHeader: true },
  { id: 'type', header: 'Type', cell: (item) => item.type },
  {
    id: 'entries',
    header: 'Number of revoked entries',
    cell: (item) => formatValue(item.numberOfRevokedEntries),
  },
];

/** "Certificate revocation lists": the lists of a trust store, to add, download and remove. */
export function RevocationsTab({ trustStore }: { trustStore: TrustStoreSummary }) {
  const reportError = useReportError();
  const revocations = useTrustStoreRevocations(trustStore.name);
  const download = useDownloadPemFile();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<TrustStoreRevocation | null>(null);
  const items = revocations.data ?? [];
  const selected = items.find(({ revocationId }) => revocationId === selectedId);

  return (
    <SpaceBetween size="m">
      {revocations.error && (
        <ResourceErrorAlert
          error={revocations.error}
          resourceLabel="the certificate revocation lists"
          onRetry={() => void revocations.refetch()}
        />
      )}
      <Table
        items={items}
        trackBy={({ revocationId }) => String(revocationId)}
        columnDefinitions={COLUMNS}
        loading={revocations.isPending}
        loadingText="Loading certificate revocation lists"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) =>
          setSelectedId(detail.selectedItems[0]?.revocationId ?? null)
        }
        ariaLabels={{
          tableLabel: 'Certificate revocation lists',
          selectionGroupLabel: 'Certificate revocation list selection',
          itemSelectionLabel: (_selection, item) => `Select revocation ${item.revocationId}`,
        }}
        header={
          <Header
            variant="h2"
            counter={revocations.data ? `(${items.length})` : undefined}
            description="Certificates that this trust store no longer trusts."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selected}
                  loading={download.isPending}
                  onClick={() =>
                    selected &&
                    download.mutate(
                      () =>
                        trustStoresApi.getRevocationList(trustStore.name, selected.revocationId),
                      {
                        onError: (error) =>
                          reportError(error, 'Failed to download the certificate revocation list'),
                      },
                    )
                  }
                >
                  Download CRL
                </Button>
                <Button disabled={!selected} onClick={() => setRemoving(selected ?? null)}>
                  Remove CRL
                </Button>
                <Button onClick={() => setAdding(true)}>Add CRL</Button>
              </SpaceBetween>
            }
          >
            Certificate revocation lists
          </Header>
        }
        empty={
          <EmptyState
            title="No certificate revocation lists"
            description="This trust store trusts every certificate that its CA bundle signed."
          />
        }
      />
      {adding && <AddRevocationModal trustStore={trustStore} onDismiss={() => setAdding(false)} />}
      {removing && (
        <RemoveRevocationModal
          trustStore={trustStore}
          revocation={removing}
          onDismiss={() => setRemoving(null)}
        />
      )}
    </SpaceBetween>
  );
}
