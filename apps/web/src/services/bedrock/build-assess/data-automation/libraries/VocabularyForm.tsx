import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';

import { FormActions } from '../../../../../components/FormActions';
import { hasErrors } from '../../../components/form-errors';
import type { RefusedLocation } from '../../../components/refused-location';
import type { SaveVocabularyInput } from './library-types';
import { JobLocationSection } from './JobLocationSection';
import { PhrasesEditor } from './PhrasesEditor';
import {
  EMPTY_PHRASE,
  locationError,
  MAX_PHRASES,
  toSaveVocabularyInput,
  validateVocabularyForm,
  type VocabularyFormValues,
} from './vocabulary-form';
import { VocabularyDescriptionField, VocabularyLanguageField } from './VocabularyFields';

const TITLE = 'Add custom vocabulary list';

interface VocabularyFormProps {
  /** Where the last job of the library wrote to. */
  outputUri: string;
  isSubmitting: boolean;
  /** Bedrock runs one job of a library at a time, so the form can't be saved. */
  isJobRunning: boolean;
  /** Why the last save failed, above the buttons. */
  saveError?: string;
  /** The location that the last save was refused for. */
  refusedLocation?: RefusedLocation;
  onSubmit: (id: string, input: SaveVocabularyInput) => void;
  onCancel: () => void;
}

/** "Add custom vocabulary list" with the console's method "Add manually". */
export function VocabularyForm({
  outputUri,
  isSubmitting,
  isJobRunning,
  saveError,
  refusedLocation,
  onSubmit,
  onCancel,
}: VocabularyFormProps) {
  const [values, setValues] = useState<VocabularyFormValues>({
    id: '',
    description: '',
    language: null,
    phrases: [EMPTY_PHRASE],
    outputUri,
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateVocabularyForm(values);
  const shown = hasSubmitted ? errors : null;

  function change(changes: Partial<VocabularyFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (isJobRunning) return;
    setHasSubmitted(true);
    if (hasErrors(errors) || !values.language) return;
    onSubmit(values.id, toSaveVocabularyInput(values, values.language));
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">{TITLE}</Header>}
        errorText={saveError}
        actions={
          <FormActions
            submitLabel={TITLE}
            isSubmitting={isSubmitting}
            isSubmitDisabled={isJobRunning}
            onCancel={onCancel}
          />
        }
      >
        <SpaceBetween size="l">
          {isJobRunning && (
            <Alert type="info" header="An ingestion job of this library is running">
              You can save when the job has ended.
            </Alert>
          )}
          <Container header={<Header variant="h2">List details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="List name"
                constraintText="Use only letters, numbers, hyphens, underscores, and no spaces. Maximum of 128 characters."
                errorText={shown?.id ?? undefined}
              >
                <Input
                  value={values.id}
                  placeholder="my_vocabulary_list"
                  invalid={Boolean(shown?.id)}
                  onChange={({ detail }) => change({ id: detail.value })}
                />
              </FormField>
              <VocabularyLanguageField
                value={values.language}
                errorText={shown?.language}
                onChange={(language) => change({ language })}
              />
              <VocabularyDescriptionField
                value={values.description}
                errorText={shown?.description}
                onChange={(description) => change({ description })}
              />
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Phrases</Header>}>
            <FormField stretch errorText={shown?.phraseCount ?? undefined}>
              <PhrasesEditor
                phrases={values.phrases}
                errors={shown?.phrases ?? []}
                maxPhrases={MAX_PHRASES}
                onChange={(phrases) => change({ phrases })}
              />
            </FormField>
          </Container>
          <JobLocationSection
            value={values.outputUri}
            errorText={
              (hasSubmitted && locationError(values.outputUri, refusedLocation)) || undefined
            }
            onChange={(location) => change({ outputUri: location })}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}
