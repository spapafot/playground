import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent, type ReactNode } from 'react';

import { FormActions } from '../../../../../components/FormActions';
import { hasErrors } from '../../../components/form-errors';
import type { RefusedLocation } from '../../../components/refused-location';
import { JobLocationSection } from './JobLocationSection';
import type { SaveVocabularyInput } from './library-types';
import { PhrasesTable } from './PhrasesTable';
import {
  locationError,
  toSaveVocabularyInput,
  validateVocabularyForm,
  type VocabularyFormValues,
  vocabularyUpdates,
} from './vocabulary-form';
import { VocabularyDescriptionField, VocabularyLanguageField } from './VocabularyFields';

const FORM_COLUMNS = [
  { colspan: { default: 12, m: 8 } },
  { colspan: { default: 12, m: 4 } },
] as const;

interface VocabularyUpdateFormProps {
  initialValues: VocabularyFormValues;
  isSubmitting: boolean;
  /** Bedrock runs one job of a library at a time, so the form can't be saved. */
  isJobRunning: boolean;
  /** Why the last save failed. */
  saveError?: string;
  /** The location that the last save was refused for. */
  refusedLocation?: RefusedLocation;
  /** Shown after a save that was refused because of a change elsewhere. */
  changedAlert?: ReactNode;
  /** The first change of the user, and each one after it. */
  onEdit: () => void;
  onSubmit: (input: SaveVocabularyInput) => void;
  onCancel: () => void;
}

/** The page of a list: its language and phrases, and next to them what a save would change. */
export function VocabularyUpdateForm({
  initialValues,
  isSubmitting,
  isJobRunning,
  saveError,
  refusedLocation,
  changedAlert,
  onEdit,
  onSubmit,
  onCancel,
}: VocabularyUpdateFormProps) {
  const [values, setValues] = useState(initialValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateVocabularyForm(values, initialValues.phrases.length);
  const shown = hasSubmitted ? errors : null;
  const updates = vocabularyUpdates(initialValues, values);
  // After a change elsewhere the same form can be saved again, to replace that change
  const canSave = !isJobRunning && (updates.length > 0 || Boolean(changedAlert));
  const failure = saveError ?? shown?.phraseCount;

  function change(changes: Partial<VocabularyFormValues>): void {
    onEdit();
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (!canSave) return;
    setHasSubmitted(true);
    if (hasErrors(errors) || !values.language) return;
    onSubmit(toSaveVocabularyInput(values, values.language));
  }

  return (
    <form onSubmit={submit} noValidate>
      <ContentLayout header={<Header variant="h1">{values.id}</Header>}>
        <SpaceBetween size="l">
          {isJobRunning && (
            <Alert type="info" header="An ingestion job of this library is running">
              This page can still show the list as it was before the job. You can save when the job
              has ended.
            </Alert>
          )}
          <Grid gridDefinition={FORM_COLUMNS}>
            <SpaceBetween size="l">
              <Container>
                <SpaceBetween size="l">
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
              <PhrasesTable phrases={values.phrases} onChange={(phrases) => change({ phrases })} />
            </SpaceBetween>
            <Container
              header={
                <Header
                  variant="h2"
                  description="Review your changes before saving. All changes will be processed as a single update. Only one update can be processed at a time."
                >
                  Summary of updates
                </Header>
              }
            >
              <SpaceBetween size="l">
                {updates.length > 0 ? (
                  <ul aria-label="Summary of updates">
                    {updates.map((update) => (
                      <li key={update}>{update}</li>
                    ))}
                  </ul>
                ) : (
                  <Box>No updates.</Box>
                )}
                <JobLocationSection
                  value={values.outputUri}
                  errorText={
                    (hasSubmitted && locationError(values.outputUri, refusedLocation)) || undefined
                  }
                  onChange={(outputUri) => change({ outputUri })}
                />
                {changedAlert}
                {failure && <Alert type="error">{failure}</Alert>}
                <Box float="right">
                  <FormActions
                    submitLabel="Save updates"
                    isSubmitting={isSubmitting}
                    isSubmitDisabled={!canSave}
                    onCancel={onCancel}
                  />
                </Box>
              </SpaceBetween>
            </Container>
          </Grid>
        </SpaceBetween>
      </ContentLayout>
    </form>
  );
}
