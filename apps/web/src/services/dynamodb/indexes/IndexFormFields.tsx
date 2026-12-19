import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup, { type RadioGroupProps } from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { formatKeyLong } from '../dynamodb-format';
import type { DistanceFunction, KeyAttribute, ProjectionType } from '../dynamodb-types';
import { KeyField } from '../tables/create-table/TableDetailsSection';
import {
  INDEX_NAME_CONSTRAINT,
  MAX_DIMENSIONS,
  suggestIndexName,
  type IndexDraft,
  type IndexDraftErrors,
  type VectorIndexDraft,
  type VectorIndexDraftErrors,
} from './index-form';

const PROJECTION_ITEMS: RadioGroupProps.RadioButtonDefinition[] = [
  {
    value: 'ALL',
    label: 'All',
    description: 'All of the table attributes are projected into the index.',
  },
  {
    value: 'KEYS_ONLY',
    label: 'Only keys',
    description: 'Only the index and primary keys are projected into the index.',
  },
  {
    value: 'INCLUDE',
    label: 'Include',
    description: 'Only the specified attributes are projected into the index.',
  },
];

const DISTANCE_FUNCTION_LABELS: Record<DistanceFunction, string> = {
  COSINE: 'Cosine',
  EUCLIDEAN: 'Euclidean',
  DOT_PRODUCT: 'Dot product',
};

export function formatDistanceFunction(distanceFunction: DistanceFunction): string {
  return DISTANCE_FUNCTION_LABELS[distanceFunction];
}

interface ProjectionFieldsProps {
  projectionType: ProjectionType;
  nonKeyAttributes: string;
  errorText?: string;
  onChange: (changes: { projectionType?: ProjectionType; nonKeyAttributes?: string }) => void;
}

function ProjectionFields({
  projectionType,
  nonKeyAttributes,
  errorText,
  onChange,
}: ProjectionFieldsProps) {
  return (
    <SpaceBetween size="s">
      <FormField
        label="Attribute projections"
        description="Choose the attributes that are copied from the table into the index."
      >
        <RadioGroup
          ariaLabel="Attribute projections"
          value={projectionType}
          items={PROJECTION_ITEMS}
          onChange={({ detail }) => onChange({ projectionType: detail.value as ProjectionType })}
        />
      </FormField>
      {projectionType === 'INCLUDE' && (
        <FormField
          label="Projected attributes"
          description="Attribute names, separated by commas."
          errorText={errorText}
        >
          <Input
            value={nonKeyAttributes}
            placeholder="Enter attribute names"
            ariaLabel="Projected attributes"
            onChange={({ detail }) => onChange({ nonKeyAttributes: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

interface IndexFormFieldsProps {
  draft: IndexDraft;
  errors: IndexDraftErrors;
  tablePartitionKey: KeyAttribute | null;
  onChange: (changes: Partial<IndexDraft>) => void;
}

/** The fields of one global or local secondary index. */
export function IndexFormFields({
  draft,
  errors,
  tablePartitionKey,
  onChange,
}: IndexFormFieldsProps) {
  const isGlobal = draft.kind === 'GSI';
  const suggestedName = suggestIndexName(draft, tablePartitionKey?.name ?? '');

  return (
    <SpaceBetween size="l">
      {isGlobal ? (
        <KeyField
          label="Partition key"
          ariaLabel="Index partition key"
          description="The partition key of the index."
          placeholder="Enter the partition key name"
          keyName={draft.partitionKeyName}
          keyType={draft.partitionKeyType}
          errorText={errors.partitionKeyName}
          onChange={({ keyName, keyType }) =>
            onChange({
              ...(keyName === undefined ? {} : { partitionKeyName: keyName }),
              ...(keyType === undefined ? {} : { partitionKeyType: keyType }),
            })
          }
        />
      ) : (
        <FormField label="Partition key" description="Local indexes use the table's partition key.">
          {formatKeyLong(tablePartitionKey)}
        </FormField>
      )}
      <KeyField
        label={isGlobal ? 'Sort key - optional' : 'Sort key'}
        ariaLabel="Index sort key"
        description="The sort key of the index."
        placeholder="Enter the sort key name"
        keyName={draft.sortKeyName}
        keyType={draft.sortKeyType}
        errorText={errors.sortKeyName}
        onChange={({ keyName, keyType }) =>
          onChange({
            ...(keyName === undefined ? {} : { sortKeyName: keyName }),
            ...(keyType === undefined ? {} : { sortKeyType: keyType }),
          })
        }
      />
      <FormField label="Index name" constraintText={INDEX_NAME_CONSTRAINT} errorText={errors.name}>
        <Input
          value={draft.name}
          placeholder={suggestedName || 'Enter an index name'}
          ariaLabel="Index name"
          onChange={({ detail }) => onChange({ name: detail.value })}
        />
      </FormField>
      <ProjectionFields
        projectionType={draft.projectionType}
        nonKeyAttributes={draft.nonKeyAttributes}
        errorText={errors.nonKeyAttributes}
        onChange={onChange}
      />
    </SpaceBetween>
  );
}

const DISTANCE_FUNCTION_OPTIONS = (Object.keys(DISTANCE_FUNCTION_LABELS) as DistanceFunction[]).map(
  (value) => ({ value, label: DISTANCE_FUNCTION_LABELS[value] }),
);

interface VectorIndexFormFieldsProps {
  draft: VectorIndexDraft;
  errors: VectorIndexDraftErrors;
  onChange: (changes: Partial<VectorIndexDraft>) => void;
}

/** The fields of one vector index. */
export function VectorIndexFormFields({ draft, errors, onChange }: VectorIndexFormFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Vector attribute"
        description="The attribute that holds each item's vector, a list of numbers."
        errorText={errors.vectorAttribute}
      >
        <Input
          value={draft.vectorAttribute}
          placeholder="Enter the attribute name"
          ariaLabel="Vector attribute"
          onChange={({ detail }) => onChange({ vectorAttribute: detail.value })}
        />
      </FormField>
      <FormField
        label="Dimensions"
        description="The number of values in each vector."
        constraintText={`From 1 to ${MAX_DIMENSIONS}.`}
        errorText={errors.dimensions}
      >
        <Input
          type="number"
          inputMode="numeric"
          value={draft.dimensions}
          ariaLabel="Dimensions"
          onChange={({ detail }) => onChange({ dimensions: detail.value })}
        />
      </FormField>
      <FormField
        label="Distance function"
        description="How the similarity of two vectors is measured."
      >
        <Select
          ariaLabel="Distance function"
          selectedOption={{
            value: draft.distanceFunction,
            label: DISTANCE_FUNCTION_LABELS[draft.distanceFunction],
          }}
          options={DISTANCE_FUNCTION_OPTIONS}
          onChange={({ detail }) =>
            onChange({ distanceFunction: detail.selectedOption.value as DistanceFunction })
          }
        />
      </FormField>
      <FormField label="Index name" constraintText={INDEX_NAME_CONSTRAINT} errorText={errors.name}>
        <Input
          value={draft.name}
          placeholder="Enter an index name"
          ariaLabel="Index name"
          onChange={({ detail }) => onChange({ name: detail.value })}
        />
      </FormField>
      <ProjectionFields
        projectionType={draft.projectionType}
        nonKeyAttributes={draft.nonKeyAttributes}
        errorText={errors.nonKeyAttributes}
        onChange={onChange}
      />
    </SpaceBetween>
  );
}
