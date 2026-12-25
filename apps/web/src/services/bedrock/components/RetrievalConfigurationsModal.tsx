import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import type { SearchType } from '../bedrock-types';
import {
  FILTER_OPERATORS,
  hasRetrievalErrors,
  UNMANAGED_OPERATORS,
  type RetrievalDraft,
  validateRetrievalDraft,
} from './retrieval-draft';

const OPERATOR_OPTIONS = FILTER_OPERATORS.map((value) => ({ value, label: value }));
const MANAGED_OPERATOR_OPTIONS = OPERATOR_OPTIONS.filter(
  ({ value }) => !UNMANAGED_OPERATORS.has(value),
);
const NO_OPERATOR = { value: '', label: '-' };
const FILTER_COLUMNS = [{ colspan: 6 }, { colspan: 6 }];

interface RetrievalConfigurationsModalProps {
  value: RetrievalDraft;
  /** A managed Knowledge Base always runs a hybrid search and takes fewer filter operators. */
  isManaged?: boolean;
  onChange: (value: RetrievalDraft) => void;
  onDismiss: () => void;
}

/**
 * The console's "Configurations": every change counts at once and "Close" only closes. Mount it only
 * while it is open.
 */
export function RetrievalConfigurationsModal({
  value,
  isManaged = false,
  onChange,
  onDismiss,
}: RetrievalConfigurationsModalProps) {
  // Not while the first filter is being typed: the form reports the errors when it is submitted
  const [showsErrors] = useState(() => hasRetrievalErrors(value));
  const operatorOptions = isManaged ? MANAGED_OPERATOR_OPTIONS : OPERATOR_OPTIONS;
  const errors = showsErrors ? validateRetrievalDraft(value) : {};

  function change(changes: Partial<RetrievalDraft>): void {
    onChange({ ...value, ...changes });
  }

  return (
    <Modal
      visible
      header="Configurations"
      closeAriaLabel="Close configurations"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <Button formAction="none" onClick={onDismiss}>
            Close
          </Button>
        </Box>
      }
    >
      <SpaceBetween size="l">
        {!isManaged && (
          <ExpandableSection
            variant="stacked"
            defaultExpanded
            headerText="Search Type"
            headerDescription="Select search type to customize query strategy."
          >
            <SpaceBetween size="s">
              <Toggle
                checked={value.overridesSearch}
                description="Default search chooses the best option between hybrid search and semantic search for your vector store for better accuracy."
                onChange={({ detail }) => change({ overridesSearch: detail.checked })}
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
                  onChange={({ detail }) => change({ searchType: detail.value as SearchType })}
                />
              </FormField>
            </SpaceBetween>
          </ExpandableSection>
        )}
        <ExpandableSection
          variant="stacked"
          defaultExpanded
          headerText="Source chunks"
          headerDescription="Specify the max no. of source chunks to return."
        >
          <FormField
            label="Maximum number of source chunks"
            constraintText="Enter a number between 1 and 100"
            errorText={errors.numberOfResults}
          >
            <Input
              type="number"
              placeholder="5"
              value={value.numberOfResults}
              onChange={({ detail }) => change({ numberOfResults: detail.value })}
            />
          </FormField>
        </ExpandableSection>
        <ExpandableSection
          variant="stacked"
          defaultExpanded
          headerText="Filters"
          headerDescription="Apply metadata-based filters to query the Knowledge Base."
        >
          <SpaceBetween size="s">
            <Grid gridDefinition={FILTER_COLUMNS}>
              <FormField label="Key" errorText={errors.filterKey}>
                <Input
                  placeholder="Enter a key"
                  value={value.filterKey}
                  onChange={({ detail }) => change({ filterKey: detail.value })}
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
                    change({ filterOperator: detail.selectedOption.value || null })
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
                onChange={({ detail }) => change({ filterValue: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        </ExpandableSection>
      </SpaceBetween>
    </Modal>
  );
}
