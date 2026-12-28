import Alert from '@cloudscape-design/components/alert';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Select, { type SelectProps } from '@cloudscape-design/components/select';

import { REPLICA_REGION_OPTIONS } from '../replica-regions';
import type { ReplicaRegionInput } from '../secretsmanager-types';
import { EncryptionKeySelect } from './EncryptionKeySelect';

/** One "AWS Region" row while it is being edited; region is empty until one is chosen. */
export interface ReplicaRegionDraft {
  region: string;
  /** Null for aws/secretsmanager. */
  kmsKeyId: string | null;
}

export const REPLICATION_DOCUMENTATION_URL =
  'https://docs.aws.amazon.com/secretsmanager/latest/userguide/create-manage-multi-region-secrets.html';

export const REGION_REQUIRED = 'Region needs to be selected';

export function validateReplicaRows(rows: readonly ReplicaRegionDraft[]): Array<string | null> {
  return rows.map((row) => (row.region ? null : REGION_REQUIRED));
}

export function toReplicaRegionInputs(rows: readonly ReplicaRegionDraft[]): ReplicaRegionInput[] {
  return rows
    .filter((row) => row.region)
    .map((row) => ({ region: row.region, ...(row.kmsKeyId && { kmsKeyId: row.kmsKeyId }) }));
}

/** The info Playground adds wherever replicas are made: the emulator runs one Region. */
export function SingleRegionAlert() {
  return (
    <Alert type="info">
      Playground runs one Region, us-east-1. The emulator records each replica and reports it as in
      sync, but no second Region is running, so a replica cannot be opened.
    </Alert>
  );
}

interface ReplicaRegionsEditorProps {
  rows: ReplicaRegionDraft[];
  onChange: (rows: ReplicaRegionDraft[]) => void;
  showErrors: boolean;
  /** Regions the secret already replicates to; they are not offered again. */
  existingRegions?: readonly string[];
}

/** Rows of "AWS Region" and "Encryption key" with "Add Region" (capture 08). */
export function ReplicaRegionsEditor({
  rows,
  onChange,
  showErrors,
  existingRegions = [],
}: ReplicaRegionsEditorProps) {
  const errors = showErrors ? validateReplicaRows(rows) : [];

  function optionsFor(index: number): SelectProps.Option[] {
    const taken = new Set([
      ...existingRegions,
      ...rows.filter((_row, rowIndex) => rowIndex !== index).map((row) => row.region),
    ]);
    return REPLICA_REGION_OPTIONS.filter((region) => !taken.has(region.code)).map((region) => ({
      value: region.code,
      label: region.name,
      description: region.code,
    }));
  }

  function updateRow(index: number, changes: Partial<ReplicaRegionDraft>): void {
    onChange(rows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...changes } : row)));
  }

  return (
    <AttributeEditor
      items={rows}
      addButtonText="Add Region"
      removeButtonText="Remove"
      empty="No Regions added."
      definition={[
        {
          label: 'AWS Region',
          control: (row, index) => {
            const options = optionsFor(index);
            return (
              <Select
                selectedOption={options.find((option) => option.value === row.region) ?? null}
                options={options}
                placeholder="Choose a Region"
                filteringType="auto"
                ariaLabel={`AWS Region for replication ${index + 1} of ${rows.length}`}
                onChange={({ detail }) =>
                  updateRow(index, { region: detail.selectedOption.value ?? '' })
                }
              />
            );
          },
          errorText: (_row, index) => errors[index],
        },
        {
          label: 'Encryption key',
          control: (row, index) => (
            <EncryptionKeySelect
              value={row.kmsKeyId}
              ariaLabel={`Encryption key for replication ${index + 1}`}
              refreshAriaLabel={`Refresh encryption key list for ${row.region}`}
              disabled={!row.region}
              onChange={(kmsKeyId) => updateRow(index, { kmsKeyId })}
            />
          ),
        },
      ]}
      onAddButtonClick={() => onChange([...rows, { region: '', kmsKeyId: null }])}
      onRemoveButtonClick={({ detail }) =>
        onChange(rows.filter((_row, index) => index !== detail.itemIndex))
      }
    />
  );
}
