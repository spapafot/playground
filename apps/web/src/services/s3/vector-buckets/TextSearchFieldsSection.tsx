import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { saveFailure } from '../../../api/use-loaded-state';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import {
  LANGUAGE_OPTIONS,
  NEUTRAL_LANGUAGE,
  textSearchFieldErrors,
  toLanguage,
} from './text-search-fields';
import { useAddTextSearchField, useRemoveTextSearchField } from './vector-buckets-queries';
import type { TextSearchField, VectorIndexDetail, VectorIndexId } from './vector-buckets-types';
import { formatLanguage } from './vector-text';

function FieldStatus({ status }: { status: string }) {
  if (status === 'ACTIVE') return <StatusIndicator type="success">Active</StatusIndicator>;
  if (status === 'BUILDING') return <StatusIndicator type="in-progress">Building</StatusIndicator>;
  return <>{status}</>;
}

function AddFieldModal({
  id,
  takenKeys,
  onDismiss,
}: {
  id: VectorIndexId;
  takenKeys: string[];
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const addField = useAddTextSearchField(id);
  const [metadataKey, setMetadataKey] = useState('');
  const [language, setLanguage] = useState(NEUTRAL_LANGUAGE);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const field = { metadataKey: metadataKey.trim(), language: toLanguage(language) };
  const [keyError] = textSearchFieldErrors([field], takenKeys);

  function submit(): void {
    setIsSubmitted(true);
    if (keyError) return;
    addField.mutate(field, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully added full-text search field "${field.metadataKey}"`,
        });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      size="large"
      header="Add full-text search field"
      saveLabel="Add field"
      error={saveFailure(addField.error, 'Failed to add full-text search field')}
      saving={addField.isPending}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Metadata key"
          description="A metadata key whose string values become searchable. S3 indexes the values the vectors already have."
          errorText={isSubmitted ? keyError : undefined}
        >
          <Input value={metadataKey} onChange={({ detail }) => setMetadataKey(detail.value)} />
        </FormField>
        <FormField
          label="Language"
          description="The analyzer that splits the text into terms. It can't be changed later."
        >
          <Select
            options={LANGUAGE_OPTIONS}
            selectedOption={LANGUAGE_OPTIONS.find((option) => option.value === language) ?? null}
            onChange={({ detail }) => setLanguage(detail.selectedOption.value ?? NEUTRAL_LANGUAGE)}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}

/** The metadata keys of an index that full-text and hybrid queries search. */
export function TextSearchFieldsSection({
  index,
  id,
}: {
  index: VectorIndexDetail;
  id: VectorIndexId;
}) {
  const { notify } = useNotifications();
  const removeField = useRemoveTextSearchField(id);
  const [selectedKey, setSelectedKey] = useState<string | undefined>();
  const [isAdding, setIsAdding] = useState(false);
  const fields = index.textSearchFields;
  // By key, because the status of a field changes while the page reads the index again
  const selected = fields.find((field) => field.metadataKey === selectedKey);

  function remove(field: TextSearchField): void {
    removeField.mutate(field.metadataKey, {
      onSuccess: () => {
        setSelectedKey(undefined);
        notify({
          type: 'success',
          content: `Successfully removed full-text search field "${field.metadataKey}"`,
        });
      },
    });
  }

  return (
    <>
      <SpaceBetween size="l">
        <Table
          items={fields}
          trackBy="metadataKey"
          selectionType="single"
          selectedItems={selected ? [selected] : []}
          onSelectionChange={({ detail }) => setSelectedKey(detail.selectedItems[0]?.metadataKey)}
          ariaLabels={{
            itemSelectionLabel: (_, field) => `Select ${field.metadataKey}`,
            selectionGroupLabel: 'Full-text search fields',
          }}
          header={
            <Header
              variant="h2"
              counter={`(${fields.length})`}
              description="Full-text and hybrid queries search the string values of these metadata keys. A field answers queries when it is active."
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    disabled={!selected}
                    loading={removeField.isPending}
                    onClick={() => selected && remove(selected)}
                  >
                    Remove
                  </Button>
                  <Button onClick={() => setIsAdding(true)}>Add field</Button>
                </SpaceBetween>
              }
            >
              Full-text search fields
            </Header>
          }
          empty={
            <Box textAlign="center" color="inherit">
              No full-text search fields.
            </Box>
          }
          columnDefinitions={[
            {
              id: 'metadataKey',
              header: 'Metadata key',
              cell: ({ metadataKey }) => metadataKey,
              isRowHeader: true,
            },
            {
              id: 'language',
              header: 'Language',
              cell: ({ language }) => formatLanguage(language),
            },
            {
              id: 'status',
              header: 'Status',
              cell: ({ status }) => <FieldStatus status={status} />,
            },
          ]}
        />
        {removeField.error && <Box color="text-status-error">{removeField.error.message}</Box>}
      </SpaceBetween>
      {isAdding && (
        <AddFieldModal
          id={id}
          takenKeys={fields.map((field) => field.metadataKey)}
          onDismiss={() => setIsAdding(false)}
        />
      )}
    </>
  );
}
