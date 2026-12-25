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
import { hasErrors } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { toolsKeys, useTarget, useUpdateTarget } from '../tools-queries';
import type { Target } from '../tools-types';
import {
  rebaseTargetValues,
  targetChanges,
  type TargetFormValues,
  targetFormValues,
  validateTargetChanges,
} from './target-form';
import { TargetFormFields } from './TargetFormFields';

/** Sends only what the user changed: a target can hold settings that this form does not have. */
function EditTargetForm({ gatewayId, target }: { gatewayId: string; target: Target }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateTarget = useUpdateTarget(gatewayId, target.id);
  const {
    state: opened,
    hasChanged,
    reloadAfter,
  } = useLoadedState(toolsKeys.target(gatewayId, target.id), target);
  const [values, setValues] = useState<TargetFormValues>(() => targetFormValues(target));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateTargetChanges(opened, values);
  const detailsPath = toolsPaths.target(gatewayId, target.id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    const changes = targetChanges(opened, values);
    if (Object.keys(changes).length === 0) {
      navigate(detailsPath);
      return;
    }
    updateTarget.mutate(changes, {
      onSuccess: ({ name }) => {
        notify({ type: 'success', content: `Target ${name} updated.` });
        navigate(detailsPath);
      },
      onError: (error) => {
        const isReloaded = reloadAfter(error, (stored) =>
          setValues((current) => rebaseTargetValues(opened, current, stored)),
        );
        if (!isReloaded) notify(updateFailure(error, `target ${target.name}`));
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit target</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateTarget.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <TargetFormFields
            values={values}
            change={(changes) => setValues((current) => ({ ...current, ...changes }))}
            errors={hasSubmitted ? errors : null}
            stored={opened}
          />
          {hasChanged && (
            <ChangedElsewhereAlert setting="The target">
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
export function EditTargetPage() {
  const { gatewayId = '', targetId = '' } = useParams();
  const query = useTarget(gatewayId, targetId);
  const { error, refetch } = query;
  const target = freshData(query);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Target not found"
        message={`Target ${targetId} does not exist in the emulator.`}
        backHref={toolsPaths.gateway(gatewayId)}
        backText="Go to the gateway"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="target" onRetry={() => void refetch()} />
    );
  }
  if (!target) return <LoadingState text="Loading target" />;
  return <EditTargetForm gatewayId={gatewayId} target={target} />;
}
