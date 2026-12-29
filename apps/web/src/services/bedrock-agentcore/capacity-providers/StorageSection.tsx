import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { CollapsibleSection } from '../components/CollapsibleSection';
import {
  hasError,
  MAX_VOLUMES,
  newVolume,
  type VolumeDraft,
  type VolumeErrors,
} from './capacity-form';
import { VolumePanel } from './VolumePanel';

interface StorageSectionProps {
  volumes: readonly VolumeDraft[];
  /** One entry per volume, shown once the form was submitted. */
  errors: readonly VolumeErrors[] | undefined;
  onChange: (volumes: VolumeDraft[]) => void;
}

interface OpenPanel {
  /** A new panel, with its own draft, for each opening. */
  key: string;
  volume: VolumeDraft;
  /** The volume of the form that the panel changes, null for a new one. */
  replaced: VolumeDraft | null;
}

/** The fields are in a panel, so the section names the volume that a message belongs to. */
function errorTexts(volumes: readonly VolumeDraft[], errors: readonly VolumeErrors[]): string {
  return errors
    .flatMap((error, index) =>
      hasError(error)
        ? [`${volumes[index]?.name}: ${Object.values(error).filter(Boolean).join(' ')}`]
        : [],
    )
    .join(' ');
}

/** "Storage configurations": the persistent volumes, which are added and changed in a panel. */
export function StorageSection({ volumes, errors = [], onChange }: StorageSectionProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [panel, setPanel] = useState<OpenPanel | null>(null);
  const rows = volumes.map((volume, index) => ({ ...volume, index }));
  const selected = rows.find(({ index }) => index === selectedIndex);
  const errorText = errorTexts(volumes, errors);

  function open(volume: VolumeDraft, replaced: VolumeDraft | null): void {
    setPanel({ key: crypto.randomUUID(), volume, replaced });
  }

  function save(volume: VolumeDraft): void {
    if (!panel) return;
    const { replaced } = panel;
    onChange(
      replaced
        ? volumes.map((other) => (other === replaced ? volume : other))
        : [...volumes, volume],
    );
    setPanel(null);
  }

  function remove(removedIndex: number): void {
    onChange(volumes.filter((_volume, index) => index !== removedIndex));
    setSelectedIndex(null);
  }

  return (
    <>
      <CollapsibleSection
        header="Storage configurations"
        count={volumes.length}
        description="Configure EBS (Elastic Block Store) volumes that attach to your EC2 instances for persistent storage. The volume(s) will be created when this capacity provider is created."
        hasError={errorText !== ''}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              formAction="none"
              disabled={!selected}
              onClick={() => selected && remove(selected.index)}
            >
              Delete
            </Button>
            <Button
              formAction="none"
              disabled={!selected}
              onClick={() => {
                const volume = selected && volumes[selected.index];
                if (volume) open(volume, volume);
              }}
            >
              Edit
            </Button>
            <Button
              formAction="none"
              disabled={volumes.length >= MAX_VOLUMES}
              onClick={() => open(newVolume(), null)}
            >
              Add volume
            </Button>
          </SpaceBetween>
        }
      >
        <FormField errorText={errorText || undefined} stretch>
          <Table
            items={rows}
            trackBy={({ index }) => String(index)}
            variant="embedded"
            selectionType="single"
            selectedItems={selected ? [selected] : []}
            onSelectionChange={({ detail }) =>
              setSelectedIndex(detail.selectedItems[0]?.index ?? null)
            }
            ariaLabels={{
              tableLabel: 'Storage configurations',
              selectionGroupLabel: 'Storage configurations',
              itemSelectionLabel: (_selection, { name }) => `Select ${name}`,
            }}
            empty="No volumes"
            columnDefinitions={[
              { id: 'name', header: 'Name', cell: ({ name }) => name, isRowHeader: true },
              { id: 'type', header: 'Type', cell: ({ type }) => type },
              {
                id: 'source',
                header: 'Source',
                cell: ({ snapshotId }) => snapshotId || 'New volume',
              },
            ]}
          />
        </FormField>
      </CollapsibleSection>
      {panel && (
        <VolumePanel
          key={panel.key}
          volume={panel.volume}
          otherNames={volumes.filter((other) => other !== panel.replaced).map(({ name }) => name)}
          saveLabel={panel.replaced ? 'Save changes' : 'Add volume'}
          onSave={save}
          onDismiss={() => setPanel(null)}
        />
      )}
    </>
  );
}
