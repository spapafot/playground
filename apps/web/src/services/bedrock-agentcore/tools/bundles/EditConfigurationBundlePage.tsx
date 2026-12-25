import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { freshData } from '../../../../api/fresh-data';
import { useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { updateFailure } from '../../components/update-failure';
import { toolsPaths } from '../tools-paths';
import { toolsKeys, useConfigurationBundle, useUpdateConfigurationBundle } from '../tools-queries';
import type { ConfigurationBundle } from '../tools-types';
import {
  bundleChanges,
  type BundleFormValues,
  bundleFormValues,
  hasBundleErrors,
  rebaseBundleValues,
  validateBundleChanges,
} from './bundle-form';
import { BundleFormFields } from './BundleFormFields';

/** A save makes a new version of the bundle on top of the one that the form was opened with. */
function EditBundleForm({ bundle }: { bundle: ConfigurationBundle }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateBundle = useUpdateConfigurationBundle(bundle.id);
  const {
    state: opened,
    hasChanged,
    reloadAfter,
  } = useLoadedState(toolsKeys.bundle(bundle.id), bundle);
  const [values, setValues] = useState<BundleFormValues>(() => bundleFormValues(bundle));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateBundleChanges(opened, values);
  const detailsPath = toolsPaths.bundle(bundle.id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasBundleErrors(errors)) return;
    const changes = bundleChanges(opened, values);
    if (!changes) {
      navigate(detailsPath);
      return;
    }
    updateBundle.mutate(changes, {
      onSuccess: ({ name }) => {
        notify({ type: 'success', content: `Configuration bundle ${name} updated.` });
        navigate(detailsPath);
      },
      onError: (error) => {
        const isReloaded = reloadAfter(error, (stored) =>
          setValues((current) => rebaseBundleValues(opened, current, stored)),
        );
        if (!isReloaded) notify(updateFailure(error, `configuration bundle ${bundle.name}`));
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description="A save makes a new version of the bundle.">
            Edit configuration bundle
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateBundle.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <BundleFormFields
            values={values}
            onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
            errors={hasSubmitted ? errors : null}
            commitMessageLabel="Commit message"
            commitMessageDescription="Describes what this version changes."
            needsComponent={opened.components.length > 0}
          />
          {hasChanged && (
            <ChangedElsewhereAlert setting="The configuration bundle">
              The form now holds your changes on top of the newest version. Check them and save
              again.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. */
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
