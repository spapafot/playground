import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import type { SearchType } from '../bedrock-types';
import {
  FILTER_OPERATORS,
  type RetrievalDraft,
  type RetrievalErrors,
  UNMANAGED_OPERATORS,
} from './retrieval-draft';

const OPERATOR_OPTIONS = FILTER_OPERATORS.map((value) => ({ value, label: value }));
const MANAGED_OPERATOR_OPTIONS = OPERATOR_OPTIONS.filter(
  ({ value }) => !UNMANAGED_OPERATORS.has(value),
);
const NO_OPERATOR = { value: '', label: '-' };
const FILTER_COLUMNS = [{ colspan: 6 }, { colspan: 6 }];

interface RetrievalFieldsProps {
  value: RetrievalDraft;
  onChange: (changes: Partial<RetrievalDraft>) => void;
}

/** "Override default search" with the two search types, for a vector store that has both. */
export function SearchTypeFields({ value, onChange }: RetrievalFieldsProps) {
  return (
    <SpaceBetween size="s">
      <Toggle
        checked={value.overridesSearch}
        description="Default search chooses the best option between hybrid search and semantic search for your vector store for better accuracy."
        onChange={({ detail }) => onChange({ overridesSearch: detail.checked })}
      >
        Override default search
      </Toggle>
      <FormField label="Choose your preferred option for searching your vector store:">
        <RadioGroup
          value={value.searchType}
          items={[
            {
              value: 'HYBRID',
              label: 'Hybrid search (semantic & text)',
              description:
                'Combines relevancy scores from semantic and text search to provide greater accuracy.',
              disabled: !value.overridesSearch,
            },
            {
              value: 'SEMANTIC',
              label: 'Semantic search only',
              description: 'Uses vector embeddings to deliver relevant results.',
              disabled: !value.overridesSearch,
            },
          ]}
          onChange={({ detail }) => onChange({ searchType: detail.value as SearchType })}
        />
      </FormField>
    </SpaceBetween>
  );
}

interface MetadataFilterFieldsProps extends RetrievalFieldsProps {
  errors: RetrievalErrors;
  /** A managed Knowledge Base takes fewer operators. */
  isManaged: boolean;
}

/** One filter on the metadata of the documents: a key, an operator and a value. */
export function MetadataFilterFields({
  value,
  errors,
  isManaged,
  onChange,
}: MetadataFilterFieldsProps) {
  const operatorOptions = isManaged ? MANAGED_OPERATOR_OPTIONS : OPERATOR_OPTIONS;
  return (
    <SpaceBetween size="s">
      <Grid gridDefinition={FILTER_COLUMNS}>
        <FormField label="Key" errorText={errors.filterKey}>
          <Input
            placeholder="Enter a key"
            value={value.filterKey}
            onChange={({ detail }) => onChange({ filterKey: detail.value })}
          />
        </FormField>
        <FormField label="Operator" errorText={errors.filterOperator}>
          <Select
            placeholder="Select operator"
            selectedOption={
              operatorOptions.find((option) => option.value === value.filterOperator) ?? null
            }
            options={[NO_OPERATOR, ...operatorOptions]}
            onChange={({ detail }) =>
              onChange({ filterOperator: detail.selectedOption.value || null })
            }
          />
        </FormField>
      </Grid>
      <FormField
        label="Value"
        constraintText={
          'Numbers and true or false keep their type; put them in quotes to compare text. For "in" and "notIn", put commas between the values.'
        }
        errorText={errors.filterValue}
      >
        <Input
          placeholder="Enter a value"
          value={value.filterValue}
          onChange={({ detail }) => onChange({ filterValue: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}
