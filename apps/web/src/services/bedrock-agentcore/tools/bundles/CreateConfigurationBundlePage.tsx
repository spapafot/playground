import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { type TagDraft, toTagMap, validateTags } from '../../../../utils/tags';
import { TagsContainer } from '../../components/TagsContainer';
import { toolsPaths } from '../tools-paths';
import { useCreateConfigurationBundle } from '../tools-queries';
import {
  type BundleFormValues,
  hasBundleErrors,
  newRow,
  toCreateBundleInput,
  validateBundleForm,
} from './bundle-form';
import { BundleFormFields } from './BundleFormFields';

/** Built without a capture. */
export function CreateConfigurationBundlePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createBundle = useCreateConfigurationBundle();
  const [values, setValues] = useState<BundleFormValues>({
    name: '',
    description: '',
    commitMessage: '',
    components: [newRow([])],
  });
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateBundleForm(values);
  const cancel = () => navigate(toolsPaths.gateways('configuration-bundles'));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasBundleErrors(errors) || validateTags(tags).some(Boolean)) return;
    createBundle.mutate(
      { ...toCreateBundleInput(values), tags: toTagMap(tags) },
      {
        onSuccess: (bundle) => {
          notify({ type: 'success', content: `Configuration bundle ${bundle.name} created.` });
          navigate(toolsPaths.bundle(bundle.id));
        },
        onError: (error) => reportError(error, 'Failed to create configuration bundle'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create configuration bundle</Header>}
        actions={
          <FormActions
            submitLabel="Create configuration bundle"
            isSubmitting={createBundle.isPending}
            onCancel={cancel}
          />
        }
      >
        <SpaceBetween size="l">
          <BundleFormFields
            values={values}
            onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
            errors={hasSubmitted ? errors : null}
            commitMessageLabel={
              <>
                Commit message - <i>optional</i>
              </>
            }
            commitMessageDescription="Describes the first version of the bundle."
          />
          <TagsContainer tags={tags} onChange={setTags} hasSubmitted={hasSubmitted} />
        </SpaceBetween>
      </Form>
    </form>
  );
}
