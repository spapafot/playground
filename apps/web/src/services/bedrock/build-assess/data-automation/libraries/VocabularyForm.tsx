import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent, type ReactNode } from 'react';

import { FormActions } from '../../../../../components/FormActions';
import { hasErrors } from '../../../components/form-errors';
import type { RefusedLocation } from '../../../components/refused-location';
import { NAME_CONSTRAINT } from '../project-form';
import { DESCRIPTION_CONSTRAINT } from './library-form';
import { isVocabularyLanguage, LANGUAGE_OPTIONS } from './library-format';
import type { SaveVocabularyInput } from './library-types';
import { OutputLocationField } from './OutputLocationField';
import { PhrasesEditor } from './PhrasesEditor';
import {
  hasContentChanges,
  locationError,
  MAX_PHRASES,
  toSaveVocabularyInput,
  validateVocabularyForm,
  type VocabularyFormValues,
} from './vocabulary-form';

interface VocabularyFormProps {
  title: string;
  initialValues: VocabularyFormValues;
  /** A stored list keeps its ID. */
  isStored?: boolean;
  submitLabel: string;
  isSubmitting: boolean;
  /** Bedrock runs one job of a library at a time, so the form can't be saved. */
  isJobRunning: boolean;
  /** Why the last save failed, above the buttons. */
  saveError?: string;
  /** The location that the last save was refused for. */
  refusedLocation?: RefusedLocation;
  /** Shown after a save that was refused because of a change elsewhere. */
  changedAlert?: ReactNode;
  /** The first change of the user, and each one after it. */
  onEdit?: () => void;
  onSubmit: (id: string, input: SaveVocabularyInput) => void;
  onCancel: () => void;
}

/** Add or edit a custom vocabulary list. Built without a capture, from the steps in the AWS docs. */
export function VocabularyForm({
  title,
  initialValues,
  isStored = false,
  submitLabel,
  isSubmitting,
  isJobRunning,
  saveError,
  refusedLocation,
  changedAlert,
  onEdit,
  onSubmit,
  onCancel,
}: VocabularyFormProps) {
  const [values, setValues] = useState(initialValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateVocabularyForm(values, isStored ? initialValues.phrases.length : 0);
  const shown = hasSubmitted ? errors : null;

  function change(changes: Partial<VocabularyFormValues>): void {
    onEdit?.();
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (isJobRunning) return;
    // Without a change there is no job to run
    if (isStored && !changedAlert && !hasContentChanges(initialValues, values)) {
      onCancel();
      return;
    }
    setHasSubmitted(true);
    if (hasErrors(errors) || !values.language) return;
    onSubmit(values.id, toSaveVocabularyInput(values, values.language));
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">{title}</Header>}
        errorText={saveError}
        actions={
          <FormActions
            submitLabel={submitLabel}
            isSubmitting={isSubmitting}
            isSubmitDisabled={isJobRunning}
            onCancel={onCancel}
          />
        }
      >
        <SpaceBetween size="l">
          {isJobRunning && (
            <Alert type="info" header="An ingestion job of this library is running">
              {isStored && 'This page can still show the list as it was before the job. '}
              You can save when the job has ended.
            </Alert>
          )}
          <Container header={<Header variant="h2">List details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Entity ID"
                description="Identifies the list in the library."
                constraintText={isStored ? undefined : NAME_CONSTRAINT}
                errorText={isStored ? undefined : (shown?.id ?? undefined)}
              >
                <Input
                  value={values.id}
                  readOnly={isStored}
                  placeholder="medical-en"
                  invalid={!isStored && Boolean(shown?.id)}
                  onChange={({ detail }) => change({ id: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
                constraintText={DESCRIPTION_CONSTRAINT}
                errorText={shown?.description ?? undefined}
              >
                <Textarea
                  value={values.description}
                  ariaLabel="Description"
                  placeholder="Enter a description"
                  invalid={Boolean(shown?.description)}
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
              <FormField
                label="Language"
                description="AWS allows only the characters of the language's character set. The emulator does not check them."
                errorText={shown?.language ?? undefined}
              >
                <Select
                  selectedOption={
                    LANGUAGE_OPTIONS.find(({ value }) => value === values.language) ?? null
                  }
                  options={LANGUAGE_OPTIONS}
                  placeholder="Choose a language"
                  invalid={Boolean(shown?.language)}
                  onChange={({ detail }) => {
                    const language = detail.selectedOption.value ?? null;
                    if (isVocabularyLanguage(language)) change({ language });
                  }}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                counter={`(${values.phrases.length})`}
                description="Domain-specific terms, acronyms and names that are often misrecognized in audio and video. Do not enter confidential or personal information."
              >
                Phrases
              </Header>
            }
          >
            <FormField
              stretch
              constraintText={`Up to ${MAX_PHRASES} phrases. "Display as" replaces the spoken phrase in the transcript.`}
              errorText={shown?.phraseCount ?? undefined}
            >
              <PhrasesEditor
                phrases={values.phrases}
                errors={shown?.phrases ?? []}
                onChange={(phrases) => change({ phrases })}
              />
            </FormField>
          </Container>
          <Container header={<Header variant="h2">Ingestion job</Header>}>
            <OutputLocationField
              value={values.outputUri}
              errorText={
                (hasSubmitted && locationError(values.outputUri, refusedLocation)) || undefined
              }
              onChange={(outputUri) => change({ outputUri })}
            />
          </Container>
          {changedAlert}
        </SpaceBetween>
      </Form>
    </form>
  );
}
