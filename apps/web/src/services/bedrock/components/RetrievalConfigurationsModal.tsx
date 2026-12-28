import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { hasRetrievalErrors, type RetrievalDraft, validateRetrievalDraft } from './retrieval-draft';
import { MetadataFilterFields, SearchTypeFields } from './RetrievalFields';

interface RetrievalConfigurationsModalProps {
  value: RetrievalDraft;
  onChange: (value: RetrievalDraft) => void;
  onDismiss: () => void;
}

/**
 * The console's "Configurations": every change counts at once and "Close" only closes. Mount it only
 * while it is open.
 */
export function RetrievalConfigurationsModal({
  value,
  onChange,
  onDismiss,
}: RetrievalConfigurationsModalProps) {
  // Not while the first filter is being typed: the form reports the errors when it is submitted
  const [showsErrors] = useState(() => hasRetrievalErrors(value));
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
        <ExpandableSection
          variant="stacked"
          defaultExpanded
          headerText="Search Type"
          headerDescription="Select search type to customize query strategy."
        >
          <SearchTypeFields value={value} onChange={change} />
        </ExpandableSection>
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
          <MetadataFilterFields value={value} errors={errors} isManaged={false} onChange={change} />
        </ExpandableSection>
      </SpaceBetween>
    </Modal>
  );
}
