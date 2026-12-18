import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { lambdaPaths } from '../lambda-paths';
import type { MicrovmSummary } from './microvms-api';
import { MicrovmActions } from './MicrovmActions';
import { MicrovmState } from './MicrovmState';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<MicrovmSummary>[] = [
  {
    id: 'id',
    header: 'MicroVM ID',
    cell: (item) => <RouterLink href={lambdaPaths.microvm(item.id)}>{item.id}</RouterLink>,
    isRowHeader: true,
  },
  { id: 'state', header: 'State', cell: (item) => <MicrovmState state={item.state} /> },
  {
    id: 'image',
    header: 'Image',
    cell: (item) =>
      item.imageName ? (
        <RouterLink href={lambdaPaths.microvmImage(item.imageName)}>{item.imageName}</RouterLink>
      ) : (
        EMPTY_VALUE
      ),
  },
  { id: 'version', header: 'Image version', cell: (item) => item.imageVersion ?? EMPTY_VALUE },
  { id: 'startedAt', header: 'Started', cell: (item) => formatDateTime(item.startedAt) },
];

interface MicrovmsTableProps {
  microvms: MicrovmSummary[];
  isLoading: boolean;
  /** Run MicroVM opens with this image chosen. */
  imageName?: string;
  variant: TableProps.Variant;
  headerVariant: 'h1' | 'h2';
}

/** The MicroVMs list page and an image's MicroVMs tab. */
export function MicrovmsTable({
  microvms,
  isLoading,
  imageName,
  variant,
  headerVariant,
}: MicrovmsTableProps) {
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = microvms.find((microvm) => microvm.id === selectedId) ?? null;
  return (
    <Table
      items={microvms}
      trackBy="id"
      variant={variant}
      loading={isLoading}
      loadingText="Loading MicroVMs"
      selectionType="single"
      selectedItems={selected ? [selected] : []}
      onSelectionChange={({ detail }) => setSelectedId(detail.selectedItems[0]?.id ?? null)}
      ariaLabels={{
        itemSelectionLabel: (_selection, item) => `Select ${item.id}`,
        selectionGroupLabel: 'MicroVM selection',
      }}
      columnDefinitions={COLUMN_DEFINITIONS}
      header={
        <Header
          variant={headerVariant}
          counter={`(${microvms.length})`}
          description="A MicroVM runs one image version until it is terminated or reaches its maximum duration."
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <MicrovmActions microvm={selected} />
              <Button variant="primary" onClick={() => navigate(lambdaPaths.runMicrovm(imageName))}>
                Run MicroVM
              </Button>
            </SpaceBetween>
          }
        >
          MicroVMs
        </Header>
      }
      empty={<EmptyState title="No MicroVMs" description="Run a MicroVM from an image." />}
    />
  );
}
