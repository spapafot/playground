import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import type { UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import {
  useRemoveDefaultCertificateOverride,
  useSetDefaultCertificate,
} from './operations-queries';
import type { CertificateAuthority } from './operations-types';

function yesOrEmpty(value: boolean): string {
  return value ? 'Yes' : EMPTY_VALUE;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<CertificateAuthority>[] = [
  {
    id: 'id',
    header: 'Certificate authority',
    cell: (certificate) => certificate.id,
    isRowHeader: true,
  },
  { id: 'type', header: 'Type', cell: (certificate) => certificate.type ?? EMPTY_VALUE },
  {
    id: 'validFrom',
    header: 'Valid from',
    cell: (certificate) => formatDateTime(certificate.validFrom),
  },
  {
    id: 'validTill',
    header: 'Certificate authority date',
    cell: (certificate) => formatDateTime(certificate.validTill),
  },
  {
    id: 'default',
    header: 'Default for new DB instances',
    cell: (certificate) => yesOrEmpty(certificate.isDefaultForNewLaunches),
  },
  {
    id: 'override',
    header: 'Override',
    cell: (certificate) => yesOrEmpty(certificate.customerOverride),
  },
];

interface CertificateAuthoritiesTableProps {
  query: UseQueryResult<CertificateAuthority[], ApiError>;
}

/**
 * The CAs with the default for new DB instances, which ModifyCertificates overrides (built
 * without a capture; the probe showed it works).
 */
export function CertificateAuthoritiesTable({ query }: CertificateAuthoritiesTableProps) {
  const { data: certificates, error, isPending, refetch } = query;
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setDefault = useSetDefaultCertificate();
  const removeOverride = useRemoveDefaultCertificateOverride();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = certificates?.find((certificate) => certificate.id === selectedId);
  const hasOverride = certificates?.some((certificate) => certificate.customerOverride) ?? false;

  function makeDefault(certificate: CertificateAuthority): void {
    setDefault.mutate(certificate.id, {
      onSuccess: () =>
        notify({
          type: 'success',
          content: `${certificate.id} is now the default certificate authority for new DB instances.`,
        }),
      onError: (mutationError) =>
        reportError(mutationError, `Failed to make ${certificate.id} the default`),
    });
  }

  function restoreSystemDefault(): void {
    removeOverride.mutate(undefined, {
      onSuccess: async () => {
        const { data } = await refetch();
        const systemDefault = data?.find((certificate) => certificate.isDefaultForNewLaunches);
        notify({
          type: 'success',
          content: `Removed the override; new DB instances use ${systemDefault?.id ?? 'the system default'}.`,
        });
      },
      onError: (mutationError) => reportError(mutationError, 'Failed to remove the override'),
    });
  }

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="certificate authorities"
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <Table
      items={certificates ?? []}
      columnDefinitions={COLUMN_DEFINITIONS}
      variant="container"
      wrapLines
      selectionType="single"
      trackBy="id"
      selectedItems={selected ? [selected] : []}
      onSelectionChange={({ detail }) => setSelectedId(detail.selectedItems[0]?.id ?? null)}
      loading={isPending}
      loadingText="Loading certificate authorities"
      ariaLabels={{
        selectionGroupLabel: 'Certificate authority selection',
        itemSelectionLabel: (_selection, certificate) => `Select ${certificate.id}`,
        tableLabel: 'Certificate authorities',
      }}
      empty={
        <EmptyState
          title="No certificate authorities"
          description="The emulator answered no certificate authorities."
        />
      }
      header={
        <Header
          counter={`(${certificates?.length ?? 0})`}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <DoubleClickGuard>
                <Button
                  disabled={!hasOverride}
                  loading={removeOverride.isPending}
                  onClick={restoreSystemDefault}
                >
                  Remove override
                </Button>
              </DoubleClickGuard>
              <DoubleClickGuard>
                <Button
                  variant="primary"
                  disabled={!selected || selected.isDefaultForNewLaunches}
                  loading={setDefault.isPending}
                  onClick={() => selected && makeDefault(selected)}
                >
                  Set as default
                </Button>
              </DoubleClickGuard>
            </SpaceBetween>
          }
        >
          Certificate authorities
        </Header>
      }
    />
  );
}
