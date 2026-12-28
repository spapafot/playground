import Box from '@cloudscape-design/components/box';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { dialogFailure } from '../../../../../components/dialog-failure';
import { FormModal } from '../../../../../components/FormModal';
import { TagsEditor } from '../../../../../components/TagsEditor';
import { useNotifications } from '../../../../../shell/notifications';
import { hasErrors } from '../../../components/form-errors';
import { DEFAULT_KMS_KEY } from '../../../components/kms-key-draft';
import { KmsKeyFields } from '../../../components/KmsKeyFields';
import { buildAssessPaths } from '../../build-assess-paths';
import {
  DESCRIPTION_CONSTRAINT,
  type LibraryFormValues,
  toCreateLibraryInput,
  validateLibraryForm,
} from './library-form';
import { useCreateLibrary } from './library-queries';

const INITIAL_VALUES: LibraryFormValues = {
  name: '',
  description: '',
  encryptionKey: DEFAULT_KMS_KEY,
  tags: [],
};

/** "Create library" of the Libraries page. Mount it only while it is open. */
export function CreateLibraryModal({ onDismiss }: { onDismiss: () => void }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createLibrary = useCreateLibrary();
  const [values, setValues] = useState(INITIAL_VALUES);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isKeyExpanded, setIsKeyExpanded] = useState(false);
  const [areTagsExpanded, setAreTagsExpanded] = useState(false);
  const errors = validateLibraryForm(values);
  const shown = hasSubmitted ? errors : null;

  function change(changes: Partial<LibraryFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(): void {
    setHasSubmitted(true);
    // An error in a closed section would not be seen
    if (hasErrors(errors.encryptionKey)) setIsKeyExpanded(true);
    if (hasErrors(errors.tags)) setAreTagsExpanded(true);
    if (hasErrors(errors)) return;
    createLibrary.mutate(toCreateLibraryInput(values), {
      onSuccess: (library) => {
        notify({ type: 'success', content: `Library ${library.name} created.` });
        navigate(buildAssessPaths.library(library.arn));
      },
    });
  }

  return (
    <FormModal
      header="Create library"
      saveLabel="Create library"
      saving={createLibrary.isPending}
      error={dialogFailure(createLibrary.error, 'Failed to create library')}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Library name"
          constraintText="Use only letters, numbers, hyphens, or underscores. Maximum of 128 characters."
          errorText={shown?.name ?? undefined}
        >
          <Input
            value={values.name}
            placeholder="Enter a library name"
            invalid={Boolean(shown?.name)}
            onChange={({ detail }) => change({ name: detail.value })}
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
            placeholder="Enter a description for this library"
            invalid={Boolean(shown?.description)}
            onChange={({ detail }) => change({ description: detail.value })}
          />
        </FormField>
        <ExpandableSection
          headerText={
            <>
              KMS key for library editing - <i>optional</i>
            </>
          }
          expanded={isKeyExpanded}
          onChange={({ detail }) => setIsKeyExpanded(detail.expanded)}
        >
          <SpaceBetween size="m">
            <Box color="text-body-secondary">
              KMS key is used to create or edit a library resource. By default, your data is
              encrypted using a key that AWS owns and manages. To use a different key, you can
              customize your encryption settings.
            </Box>
            <KmsKeyFields
              value={values.encryptionKey}
              errorText={shown?.encryptionKey}
              onChange={(encryptionKey) => change({ encryptionKey })}
            />
          </SpaceBetween>
        </ExpandableSection>
        <ExpandableSection
          headerText={
            <>
              Tags for library editing ({values.tags.length}) - <i>optional</i>
            </>
          }
          expanded={areTagsExpanded}
          onChange={({ detail }) => setAreTagsExpanded(detail.expanded)}
        >
          <SpaceBetween size="m">
            <Box color="text-body-secondary">
              Tags are labels assigned to a library resource. Each tag consists of a key and an
              optional value. You can use tags to search and filter your resources.
            </Box>
            <TagsEditor
              tags={values.tags}
              keyErrors={shown?.tags}
              onChange={(tags) => change({ tags })}
            />
          </SpaceBetween>
        </ExpandableSection>
      </SpaceBetween>
    </FormModal>
  );
}
