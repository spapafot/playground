import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { SYMMETRIC_KEY_SPEC } from '../key-specs';
import { formatKeyMaterialState, formatKmsDateTime, formatText } from '../kms-format';
import { useKeyMaterials, useKeyRotation } from '../kms-queries';
import type { KeyMaterial, KeySummary } from '../kms-types';
import { ImportKeyMaterialModal } from './ImportKeyMaterialModal';
import { DeleteKeyMaterialModal, RotateToNewMaterialModal } from './KeyMaterialModals';

const IMPORT_STATE_LABELS: Record<string, string> = {
  IMPORTED: 'Imported',
  PENDING_IMPORT: 'Pending import',
};

function formatExpiration(expirationModel: string | null, validTo: string | null): string {
  if (expirationModel === 'KEY_MATERIAL_DOES_NOT_EXPIRE') return 'Does not expire';
  if (expirationModel === 'KEY_MATERIAL_EXPIRES') return formatKmsDateTime(validTo);
  return '-';
}

/**
 * A key never imported is listed as one entry without a key material ID, which the emulator
 * calls non-current. There is no key material yet, so it has no state.
 */
function formatMaterialState(material: KeyMaterial): string {
  if (!material.keyMaterialId) return formatKeyMaterialState(null);
  return formatKeyMaterialState(material.keyMaterialState);
}

/** After a rotation the emulator no longer reports the expiration of the earlier key material. */
function formatMaterialExpiration(material: KeyMaterial): string {
  if (material.importState === 'IMPORTED' && material.expirationModel === null) {
    return 'Not reported by the emulator';
  }
  return formatExpiration(material.expirationModel, material.validTo);
}

const MATERIAL_COLUMNS: TableProps.ColumnDefinition<KeyMaterial>[] = [
  {
    id: 'keyMaterialId',
    header: 'Key material ID',
    cell: (material) => formatText(material.keyMaterialId),
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    cell: (material) => formatText(material.description),
  },
  {
    id: 'keyMaterialState',
    header: 'Key material state',
    cell: formatMaterialState,
  },
  {
    id: 'importState',
    header: 'Import state',
    cell: (material) =>
      IMPORT_STATE_LABELS[material.importState ?? ''] ?? formatText(material.importState),
  },
  {
    id: 'expiration',
    header: 'Expiration',
    cell: formatMaterialExpiration,
  },
  {
    id: 'rotationDate',
    header: 'Rotation date',
    cell: (material) => formatKmsDateTime(material.rotationDate),
  },
];

type OpenModal =
  | { kind: 'import' }
  | { kind: 'rotate' }
  | { kind: 'delete'; keyMaterialId?: string; isCurrent: boolean }
  | null;

interface KeyMaterialTabProps {
  keySummary: KeySummary;
  /** False on keys pending deletion, which refuse every change. */
  editable: boolean;
}

function PendingImportAlert({ keySummary }: { keySummary: KeySummary }) {
  if (keySummary.keyState !== 'PendingImport') return null;
  return (
    <Alert type="info" header="Pending import">
      This key cannot be used until you import its key material.
    </Alert>
  );
}

/** Asymmetric and HMAC keys hold one key material, which KMS does not list. */
function SingleKeyMaterial({ keySummary, editable }: KeyMaterialTabProps) {
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const isImported = keySummary.keyState !== 'PendingImport';

  return (
    <SpaceBetween size="l">
      <PendingImportAlert keySummary={keySummary} />
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!editable || !isImported}
                  onClick={() => setOpenModal({ kind: 'delete', isCurrent: true })}
                >
                  Delete key material
                </Button>
                <Button
                  variant="primary"
                  disabled={!editable}
                  onClick={() => setOpenModal({ kind: 'import' })}
                >
                  Import key material
                </Button>
              </SpaceBetween>
            }
          >
            Key material
          </Header>
        }
      >
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Import state', value: isImported ? 'Imported' : 'Pending import' },
            {
              label: 'Expiration',
              value: isImported
                ? formatExpiration(keySummary.expirationModel, keySummary.validTo)
                : '-',
            },
          ]}
        />
      </Container>
      {openModal?.kind === 'import' && (
        <ImportKeyMaterialModal
          keySummary={keySummary}
          canImportNewMaterial={false}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteKeyMaterialModal
          keyId={keySummary.keyId}
          isCurrent
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </SpaceBetween>
  );
}

/** Symmetric keys list every key material, the one pending rotation included. */
function KeyMaterialList({ keySummary, editable }: KeyMaterialTabProps) {
  const { data: rotation } = useKeyRotation(keySummary.keyId);
  const rotating = rotation?.onDemandRotationStartDate != null;
  const {
    data: materials,
    error,
    isPending,
    refetch,
  } = useKeyMaterials(keySummary.keyId, { enabled: true, rotating });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const items = materials ?? [];
  const selected = items.find((material) => material.keyMaterialId === selectedId);
  const hasPendingRotation = items.some(
    (material) => material.keyMaterialState === 'PENDING_ROTATION',
  );
  // KMS takes new material for rotation once the key holds key material
  const hasImportedMaterial = items.some((material) => material.keyMaterialId !== null);

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="key material"
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <SpaceBetween size="l">
      <PendingImportAlert keySummary={keySummary} />
      <Table
        items={items}
        columnDefinitions={MATERIAL_COLUMNS}
        variant="container"
        selectionType="single"
        trackBy={(material) => material.keyMaterialId ?? 'pending'}
        selectedItems={selected ? [selected] : []}
        isItemDisabled={(material) => material.importState !== 'IMPORTED'}
        onSelectionChange={({ detail }) =>
          setSelectedId(detail.selectedItems[0]?.keyMaterialId ?? null)
        }
        loading={isPending}
        loadingText="Loading key material"
        ariaLabels={{
          selectionGroupLabel: 'Key material selection',
          itemSelectionLabel: (_selection, material) =>
            `Select ${material.keyMaterialId ?? 'key material'}`,
          tableLabel: 'Key material',
        }}
        header={
          <Header
            variant="h2"
            counter={`(${items.length})`}
            description="The key material imported into this key, and the rotations between them."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!editable || !selected}
                  onClick={() =>
                    selected?.keyMaterialId &&
                    setOpenModal({
                      kind: 'delete',
                      keyMaterialId: selected.keyMaterialId,
                      isCurrent: selected.keyMaterialState === 'CURRENT',
                    })
                  }
                >
                  Delete key material
                </Button>
                <Button
                  disabled={
                    !editable ||
                    !hasPendingRotation ||
                    keySummary.keyState !== 'Enabled' ||
                    rotating
                  }
                  onClick={() => setOpenModal({ kind: 'rotate' })}
                >
                  Rotate now
                </Button>
                <Button
                  variant="primary"
                  disabled={!editable}
                  onClick={() => setOpenModal({ kind: 'import' })}
                >
                  Import key material
                </Button>
              </SpaceBetween>
            }
          >
            Key material
          </Header>
        }
        empty={
          <EmptyState title="No key material" description="Import key material to use this key." />
        }
      />
      {openModal?.kind === 'import' && (
        <ImportKeyMaterialModal
          keySummary={keySummary}
          canImportNewMaterial={hasImportedMaterial}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.kind === 'rotate' && (
        <RotateToNewMaterialModal keyId={keySummary.keyId} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteKeyMaterialModal
          keyId={keySummary.keyId}
          keyMaterialId={openModal.keyMaterialId}
          isCurrent={openModal.isCurrent}
          onDismiss={() => {
            setOpenModal(null);
            setSelectedId(null);
          }}
        />
      )}
    </SpaceBetween>
  );
}

/** Built without a capture: the key material of a key with imported material. */
export function KeyMaterialTab({ keySummary, editable }: KeyMaterialTabProps) {
  return keySummary.keySpec === SYMMETRIC_KEY_SPEC ? (
    <KeyMaterialList keySummary={keySummary} editable={editable} />
  ) : (
    <SingleKeyMaterial keySummary={keySummary} editable={editable} />
  );
}
