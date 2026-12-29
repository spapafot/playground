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
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { suggestName } from '../../components/suggested-names';
import { useReportUpdateFailure } from '../../components/update-failure';
import { AgentNotFound } from '../components/AgentNotFound';
import { runtimePaths } from '../runtime-paths';
import {
  runtimeKeys,
  useAgentRuntime,
  useUpdateAgentRuntime,
  useUploadAgentCode,
} from '../runtime-queries';
import type { AgentRuntime } from '../runtime-types';
import {
  agentChanges,
  type AgentFormValues,
  agentValuesFrom,
  describeAgent,
  hasErrors,
  reapplyAgentEdits,
  ROLE_NAME_PREFIX,
  toAgentSettings,
  validateAgentChanges,
} from './agent-form';
import { toCodeUpload, uploadedSource } from './agent-source';
import { AgentRuntimeFormFields } from './AgentRuntimeFormFields';

/** Sends only what the user changed: a version can hold settings that this form does not have. */
function UpdateAgentForm({ runtime }: { runtime: AgentRuntime }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportFailure = useReportUpdateFailure(`agent ${runtime.name}`);
  const reportError = useReportError();
  const updateRuntime = useUpdateAgentRuntime(runtime.id);
  const uploadCode = useUploadAgentCode();
  const [defaultRoleName] = useState(() => suggestName(ROLE_NAME_PREFIX));
  const {
    state: opened,
    firstOpened,
    values,
    change,
    hasChanged,
    replaced,
    reloadAfter,
  } = useEditForm(runtimeKeys.version(runtime.id, undefined), runtime, agentValuesFrom, {
    reapply: reapplyAgentEdits,
    describe: describeAgent,
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateAgentChanges(values, firstOpened, opened);
  const nextVersion = Number(opened.version) + 1;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    const upload = toCodeUpload(values.source, runtime.name);
    if (!upload) {
      save(values);
      return;
    }
    uploadCode.mutate(upload, {
      onSuccess: () => {
        const source = uploadedSource(values.source, upload);
        change({ source });
        save({ ...values, source });
      },
      onError: (error) => reportError(error, `Failed to upload ${upload.file.name}`),
    });
  }

  function save(complete: AgentFormValues): void {
    const { role, ...settings } = agentChanges(opened, complete);
    if (!role && Object.keys(settings).length === 0) {
      navigate(runtimePaths.agent(runtime.id));
      return;
    }
    updateRuntime.mutate(
      { ...toAgentSettings(opened, settings), role },
      {
        onSuccess: (updated) => {
          notify({
            type: 'success',
            content: `Agent ${updated.name} updated to version ${updated.version}.`,
          });
          navigate(runtimePaths.agent(updated.id));
        },
        onError: (error) => reportFailure(error, reloadAfter(error)),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description={`Saving creates version ${nextVersion}. The DEFAULT endpoint moves to the new version.`}
          >
            Update {runtime.name}
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Update agent"
            isSubmitting={uploadCode.isPending || updateRuntime.isPending}
            onCancel={() => navigate(runtimePaths.agent(runtime.id))}
          />
        }
      >
        <SpaceBetween size="l">
          <AgentRuntimeFormFields
            values={values}
            errors={hasSubmitted ? errors : null}
            onChange={change}
            isUpdate
            defaultRoleName={defaultRoleName}
          />
          {hasChanged && <ChangedFieldsAlert setting="The agent" replaced={replaced} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture: a new version of an agent with other settings. */
export function UpdateAgentPage() {
  const { agentRuntimeId = '' } = useParams();
  const query = useAgentRuntime(agentRuntimeId);
  const { error, refetch } = query;
  const runtime = freshData(query);

  if (isNotFound(error)) return <AgentNotFound id={agentRuntimeId} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="agent" onRetry={() => void refetch()} />
    );
  }
  if (!runtime) return <LoadingState text="Loading agent" />;
  return <UpdateAgentForm runtime={runtime} />;
}
