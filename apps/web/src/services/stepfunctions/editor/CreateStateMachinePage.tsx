import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { LoadingState } from '../../../components/LoadingState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../components/RouterLink';
import { serviceRolesQueryKey } from '../../../components/service-role';
import { useFormFlash } from '../../../shell/use-form-flash';
import { toTagMap } from '../../../utils/tags';
import { StateMachineNotFound } from '../StateMachineNotFound';
import { stepFunctionsApi } from '../stepfunctions-api';
import { COPY_FROM_PARAM, stepFunctionsPaths } from '../stepfunctions-paths';
import {
  stepFunctionsKeys,
  useRefreshStateMachines,
  useStateMachine,
} from '../stepfunctions-queries';
import {
  blankValues,
  copyOf,
  type EditorValues,
  newRoleName,
  newRoleSuffix,
  toSettings,
} from './editor-values';
import { saveWithExecutionRole } from './save-state-machine';
import { StateMachineEditor } from './StateMachineEditor';
import { useEditorChecks } from './use-editor-checks';

const FLASH_ID = 'create-state-machine';

function useCreateStateMachine() {
  const refresh = useRefreshStateMachines();
  return useMutation<unknown, ApiError, { values: EditorValues; roleName: string }>({
    mutationFn: ({ values, roleName }) =>
      saveWithExecutionRole(values, roleName, (roleArn) =>
        stepFunctionsApi.createStateMachine({
          ...toSettings(values, roleArn),
          name: values.name,
          type: values.type,
          tags: toTagMap(values.tags),
          publishesVersion: values.publishesVersion,
        }),
      ),
    onSettled: () =>
      refresh([serviceRolesQueryKey('stepfunctions'), stepFunctionsKeys.logGroupNames]),
  });
}

function CreateStateMachineForm({ initialValues }: { initialValues: EditorValues }) {
  const navigate = useNavigate();
  const followLink = useFollowLink();
  const { reportFailure, reportSuccess } = useFormFlash(FLASH_ID);
  const creation = useCreateStateMachine();
  const [values, setValues] = useState(initialValues);
  const [roleSuffix] = useState(newRoleSuffix);
  const roleName = newRoleName(values.name, roleSuffix);
  const { view, setView, check, errors, submit } = useEditorChecks(values);

  function create(): void {
    if (!submit()) return;
    creation.mutate(
      { values, roleName },
      {
        onSuccess: () => {
          reportSuccess(`State machine ${values.name} was created.`);
          void navigate(stepFunctionsPaths.stateMachine(values.name));
        },
        onError: (error) => reportFailure(error, 'Failed to create the state machine'),
      },
    );
  }

  return (
    <StateMachineEditor
      values={values}
      onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
      isNew
      newRoleName={roleName}
      view={view}
      onViewChange={setView}
      check={check}
      errors={errors}
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button variant="link" href={stepFunctionsPaths.stateMachines} onFollow={followLink}>
            Cancel
          </Button>
          <DoubleClickGuard>
            <Button variant="primary" loading={creation.isPending} onClick={create}>
              Create
            </Button>
          </DoubleClickGuard>
        </SpaceBetween>
      }
    />
  );
}

function CopyStateMachineForm({ sourceName }: { sourceName: string }) {
  const source = useStateMachine(sourceName);
  const stateMachine = freshData(source);
  if (isNotFound(source.error)) return <StateMachineNotFound name={sourceName} />;
  if (stateMachine) {
    return (
      <OpenedForm openedWith={stateMachine}>
        {(opened) => <CreateStateMachineForm initialValues={copyOf(opened)} />}
      </OpenedForm>
    );
  }
  return source.error ? (
    <ResourceErrorAlert
      error={source.error}
      resourceLabel="state machine"
      onRetry={() => void source.refetch()}
    />
  ) : (
    <LoadingState text="Loading state machine" />
  );
}

export function CreateStateMachinePage() {
  const [searchParams] = useSearchParams();
  const sourceName = searchParams.get(COPY_FROM_PARAM);
  return sourceName === null ? (
    <CreateStateMachineForm initialValues={blankValues()} />
  ) : (
    <CopyStateMachineForm sourceName={sourceName} />
  );
}
