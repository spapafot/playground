import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { freshData } from '../../../../api/fresh-data';
import { useEditForm } from '../../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { useReportUpdateFailure } from '../../components/update-failure';
import { toolsPaths } from '../tools-paths';
import { toolsKeys, useConfigurationBundle, useUpdateConfigurationBundle } from '../tools-queries';
import type { ConfigurationBundle } from '../tools-types';
import {
  bundleChanges,
  bundleFormValues,
  describeBundle,
  hasBundleErrors,
  reapplyBundleEdits,
  validateBundleChanges,
} from './bundle-form';
import { BundleFormFields } from './BundleFormFields';
import { CreateVersionModal } from './CreateVersionModal';

/** A save makes a new version of the bundle on top of the one that the form was opened with. */
function EditBundleForm({ bundle }: { bundle: ConfigurationBundle }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateBundle = useUpdateConfigurationBundle(bundle.id);
  const {
    state: opened,
    values,
    change,
    hasChanged,
    replaced,
    reloadAfter,
  } = useEditForm(toolsKeys.bundle(bundle.id), bundle, bundleFormValues, {
    reapply: reapplyBundleEdits,
    describe: describeBundle,
  });
  const reportFailure = useReportUpdateFailure(`configuration bundle ${bundle.name}`);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [hasSubmittedDialog, setHasSubmittedDialog] = useState(false);
  const errors = validateBundleChanges(opened, values);
  const detailsPath = toolsPaths.bundle(bundle.id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasBundleErrors({ ...errors, commitMessage: null })) return;
    if (!bundleChanges(opened, values)) {
      navigate(detailsPath);
      return;
    }
    setHasSubmittedDialog(false);
    setIsDialogOpen(true);
  }

  function createVersion(): void {
    setHasSubmittedDialog(true);
    const changes = bundleChanges(opened, values);
    if (!changes || errors.commitMessage) return;
    updateBundle.mutate(changes, {
      onSuccess: ({ name }) => {
        notify({ type: 'success', content: `Configuration bundle ${name} updated.` });
        navigate(detailsPath);
      },
      // The form shows what was changed elsewhere, so it must not stay behind the dialog
      onError: (error) => {
        setIsDialogOpen(false);
        reportFailure(error, reloadAfter(error));
      },
    });
  }

  return (
    <>
      <form onSubmit={submit} noValidate>
        <Form
          header={
            <Header variant="h1" description="A save makes a new version of the bundle.">
              Edit configuration bundle
            </Header>
          }
          actions={
            <FormActions
              submitLabel="Create as new version"
              isSubmitting={updateBundle.isPending}
              onCancel={() => navigate(detailsPath)}
            />
          }
        >
          <SpaceBetween size="l">
            <BundleFormFields
              values={values}
              onChange={change}
              errors={hasSubmitted ? errors : null}
              storedComponents={bundleFormValues(opened).components}
              hasCommitMessage={false}
            />
            {hasChanged && (
              <ChangedFieldsAlert setting="The configuration bundle" replaced={replaced} />
            )}
          </SpaceBetween>
        </Form>
      </form>
      {isDialogOpen && (
        <CreateVersionModal
          branchName={opened.lineage.branchName}
          commitMessage={values.commitMessage}
          errorText={hasSubmittedDialog ? errors.commitMessage : null}
          isSaving={updateBundle.isPending}
          onChange={(commitMessage) => change({ commitMessage })}
          onSave={createVersion}
          onDismiss={() => setIsDialogOpen(false)}
        />
      )}
    </>
  );
}

/** Built without a capture, after the console's page that makes a version in a new branch. */
export function EditConfigurationBundlePage() {
  const { bundleId = '' } = useParams();
  const query = useConfigurationBundle(bundleId);
  const { error, refetch } = query;
  const bundle = freshData(query);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Configuration bundle not found"
        message={`Configuration bundle ${bundleId} does not exist in the emulator.`}
        backHref={toolsPaths.gateways('configuration-bundles')}
        backText="Go to Configuration bundles"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="configuration bundle"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!bundle) return <LoadingState text="Loading configuration bundle" />;
  return <EditBundleForm bundle={bundle} />;
}
