import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { LoadingState } from '../../../components/LoadingState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../components/RouterLink';
import { serviceRolesQueryKey } from '../../../components/service-role';
import { useFormFlash } from '../../../shell/use-form-flash';
import { changedFields } from '../../../utils/changed-fields';
import { StartExecutionModal } from '../executions/StartExecutionModal';
import { startTargetOf } from '../start-target';
import { StateMachineNotFound } from '../StateMachineNotFound';
import { stepFunctionsApi } from '../stepfunctions-api';
import { stepFunctionsPaths } from '../stepfunctions-paths';
import {
  stepFunctionsKeys,
  useRefreshStateMachines,
  useStateMachine,
} from '../stepfunctions-queries';
import type { StateMachineDetail, UpdateStateMachineInput } from '../stepfunctions-types';
import {
  describeValues,
  type EditorValues,
  newRoleName,
  newRoleSuffix,
  reapplyChanges,
  toSettings,
  valuesOf,
} from './editor-values';
import { saveWithExecutionRole } from './save-state-machine';
import { type EditorView, StateMachineEditor } from './StateMachineEditor';
import { useEditorChecks } from './use-editor-checks';

const FLASH_ID = 'edit-state-machine';

interface Save {
  opened: EditorValues;
  /** The role that the state machine has now. */
  openedRoleArn: string;
  values: EditorValues;
  roleName: string;
}

/** Only what the user changed, with what the form was opened with for the same settings. */
function toUpdate(
  { opened, openedRoleArn, values }: Save,
  roleArn: string,
): UpdateStateMachineInput {
  const loaded = toSettings(opened, openedRoleArn);
  const changes = changedFields(loaded, toSettings(values, roleArn));
  const keys = Object.keys(changes) as (keyof typeof changes)[];
  return { ...changes, loaded: Object.fromEntries(keys.map((key) => [key, loaded[key]])) };
}

function useSaveStateMachine(name: string) {
  const refresh = useRefreshStateMachines();
  return useMutation<void, ApiError, Save>({
    mutationFn: (save) =>
      saveWithExecutionRole(save.values, save.roleName, (roleArn) =>
        stepFunctionsApi.updateStateMachine(name, toUpdate(save, roleArn)),
      ),
    // Also after a refused save, whose form then takes over the new state
    onSettled: () =>
      refresh([
        stepFunctionsKeys.machine(name),
        serviceRolesQueryKey('stepfunctions'),
        stepFunctionsKeys.logGroupNames,
      ]),
  });
}

interface EditStateMachineFormProps {
  stateMachine: StateMachineDetail;
  initialView: EditorView;
  /** The form is opened anew with what was stored. */
  onSaved: (view: EditorView) => void;
}

function EditStateMachineForm({ stateMachine, initialView, onSaved }: EditStateMachineFormProps) {
  const { name } = stateMachine;
  const followLink = useFollowLink();
  const { reportFailure, reportSuccess } = useFormFlash(FLASH_ID);
  const form = useEditForm(stepFunctionsKeys.detail(name), stateMachine, valuesOf, {
    reapply: reapplyChanges,
    describe: describeValues,
  });
  const { values, opened, state } = form;
  const saving = useSaveStateMachine(name);
  const [roleSuffix] = useState(newRoleSuffix);
  const [isStarting, setIsStarting] = useState(false);
  const roleName = newRoleName(name, roleSuffix);
  const hasChanges = Object.keys(changedFields(opened, values)).length > 0;
  const { view, setView, check, errors, submit } = useEditorChecks(values, opened, initialView);

  function save(): void {
    if (!submit()) return;
    saving.mutate(
      { opened, openedRoleArn: state.roleArn, values, roleName },
      {
        onSuccess: () => {
          reportSuccess(`State machine ${name} was saved.`);
          onSaved(view);
        },
        onError: (error) => {
          if (!form.reloadAfter(error)) reportFailure(error, 'Failed to save the state machine');
        },
      },
    );
  }

  return (
    <>
      <StateMachineEditor
        values={values}
        onChange={form.change}
        isNew={false}
        newRoleName={roleName}
        view={view}
        onViewChange={setView}
        check={check}
        errors={errors}
        alert={
          form.hasChanged && (
            <ChangedFieldsAlert setting="The state machine" replaced={form.replaced} />
          )
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              variant="link"
              href={stepFunctionsPaths.stateMachine(name)}
              onFollow={followLink}
            >
              Exit
            </Button>
            <Button
              disabled={hasChanges}
              disabledReason="Save your changes first."
              onClick={() => setIsStarting(true)}
            >
              Execute
            </Button>
            <DoubleClickGuard>
              <Button
                variant="primary"
                disabled={!hasChanges}
                loading={saving.isPending}
                onClick={save}
              >
                Save
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        }
      />
      {isStarting && (
        <StartExecutionModal target={startTargetOf(state)} onDismiss={() => setIsStarting(false)} />
      )}
    </>
  );
}

export function EditStateMachinePage() {
  const { stateMachineName = '' } = useParams();
  const query = useStateMachine(stateMachineName);
  const stateMachine = freshData(query);
  const [savedCount, setSavedCount] = useState(0);
  const [view, setView] = useState<EditorView>('code');

  if (isNotFound(query.error)) return <StateMachineNotFound name={stateMachineName} />;
  if (stateMachine) {
    return (
      <OpenedForm key={savedCount} openedWith={stateMachine}>
        {(opened) => (
          <EditStateMachineForm
            stateMachine={opened}
            initialView={view}
            onSaved={(currentView) => {
              setView(currentView);
              setSavedCount((count) => count + 1);
            }}
          />
        )}
      </OpenedForm>
    );
  }
  return query.error ? (
    <ResourceErrorAlert
      error={query.error}
      resourceLabel="state machine"
      onRetry={() => void query.refetch()}
    />
  ) : (
    <LoadingState text="Loading state machine" />
  );
}
