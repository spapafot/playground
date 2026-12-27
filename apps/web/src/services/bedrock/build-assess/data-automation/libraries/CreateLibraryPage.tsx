import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../../components/FormActions';
import { TagsEditor } from '../../../../../components/TagsEditor';
import { useNotifications } from '../../../../../shell/notifications';
import { hasErrors } from '../../../components/form-errors';
import { DEFAULT_KMS_KEY } from '../../../components/kms-key-draft';
import { KmsKeySelection } from '../../../components/KmsKeySelection';
import { buildAssessPaths } from '../../build-assess-paths';
import { NAME_CONSTRAINT } from '../project-form';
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

/** Built without a capture, from the settings of CreateDataAutomationLibrary. */
export function CreateLibraryPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createLibrary = useCreateLibrary();
  const [values, setValues] = useState(INITIAL_VALUES);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateLibraryForm(values);
  const shown = hasSubmitted ? errors : null;

  function change(changes: Partial<LibraryFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    createLibrary.mutate(toCreateLibraryInput(values), {
      onSuccess: (library) => {
        notify({ type: 'success', content: `Library ${library.name} created.` });
        navigate(buildAssessPaths.library(library.arn));
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create library</Header>}
        errorText={createLibrary.error?.message}
        actions={
          <FormActions
            submitLabel="Create library"
            isSubmitting={createLibrary.isPending}
            onCancel={() => navigate(buildAssessPaths.libraries)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Library details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Library name"
                constraintText={NAME_CONSTRAINT}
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
                  placeholder="Enter a description"
                  invalid={Boolean(shown?.description)}
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <KmsKeySelection
            value={values.encryptionKey}
            errorText={shown?.encryptionKey}
            onChange={(encryptionKey) => change({ encryptionKey })}
          />
          <Container header={<Header variant="h2">Tags</Header>}>
            <TagsEditor
              tags={values.tags}
              keyErrors={shown?.tags}
              onChange={(tags) => change({ tags })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
