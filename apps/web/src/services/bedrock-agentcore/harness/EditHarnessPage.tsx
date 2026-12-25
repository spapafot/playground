import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  resolveServiceRoleArn,
  type ServiceRoleChoice,
  suggestRoleName,
} from '../components/service-role';
import { updateFailure } from '../components/update-failure';
import {
  harnessChanges,
  type HarnessFormValues,
  harnessValuesFrom,
  rebaseHarnessValues,
  ROLE_NAME_PREFIX,
  validateHarnessChanges,
} from './harness-form';
import { harnessPaths } from './harness-paths';
import { harnessKeys, useHarness, useUpdateHarness } from './harness-queries';
import type { Harness } from './harness-types';
import { HarnessFormFields } from './HarnessFormFields';
import { HarnessNotFound } from './HarnessNotFound';

/** Sends only what the user changed: a harness can hold settings that this form does not have. */
function EditHarnessForm({ harness }: { harness: Harness }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateHarness = useUpdateHarness(harness.id);
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const {
    state: opened,
    hasChanged,
    reloadAfter,
  } = useLoadedState(harnessKeys.harness(harness.id), harness);
  const [values, setValues] = useState<HarnessFormValues>(() => harnessValuesFrom(harness));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const errors = validateHarnessChanges(opened, values);
  const detailsPath = harnessPaths.harness(harness.id);

  function change(changes: Partial<HarnessFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  async function resolveRole(role: ServiceRoleChoice): Promise<string> {
    setIsCreatingRole(true);
    try {
      const roleArn = await resolveServiceRoleArn(role);
      // A retry after a failed save reuses the role instead of creating it again
      if (role.mode === 'new') change({ role: { mode: 'existing', roleArn } });
      return roleArn;
    } finally {
      setIsCreatingRole(false);
    }
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    const { role, ...changes } = harnessChanges(opened, values);
    if (!role && Object.keys(changes).length === 0) {
      navigate(detailsPath);
      return;
    }
    let roleArn: string | undefined;
    try {
      roleArn = role && (await resolveRole(role));
    } catch (error) {
      reportError(error as ApiError, 'Failed to create the service role');
      return;
    }
    updateHarness.mutate(
      { ...changes, ...(roleArn ? { roleArn } : {}) },
      {
        onSuccess: ({ name }) => {
          notify({ type: 'success', content: `Harness ${name} updated.` });
          navigate(detailsPath);
        },
        onError: (error) => {
          const isReloaded = reloadAfter(error, (stored) =>
            setValues((current) => rebaseHarnessValues(opened, current, stored)),
          );
          if (!isReloaded) notify(updateFailure(error, `harness ${harness.name}`));
        },
      },
    );
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Form
        header={<Header variant="h1">Edit {harness.name}</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={isCreatingRole || updateHarness.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <HarnessFormFields
            values={values}
            errors={hasSubmitted ? errors : null}
            onChange={change}
            storedHarness={opened}
            defaultRoleName={defaultRoleName}
          />
          {hasChanged && (
            <ChangedElsewhereAlert setting="The harness">
              The form now holds your changes on top of the current settings. Check them and save
              again.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function EditHarnessPage() {
  const { harnessId = '' } = useParams();
  const query = useHarness(harnessId);
  const { error, refetch } = query;
  const harness = freshData(query);

  if (isNotFound(error)) return <HarnessNotFound id={harnessId} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="harness" onRetry={() => void refetch()} />
    );
  }
  if (!harness) return <LoadingState text="Loading harness" />;
  return <EditHarnessForm harness={harness} />;
}
