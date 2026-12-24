import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { FormModal } from '../../../components/FormModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { MISSING_VALUE } from '../ec2-format';
import { hasErrors, parseWholeNumber } from './asg-forms';
import { formatSeconds, labelsOf } from './asg-format';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import { useGroupMutation, useLifecycleHooks } from './auto-scaling-groups-queries';
import type {
  AutoScalingGroupSummary,
  LifecycleHookChanges,
  LifecycleHookInput,
  LifecycleHookSummary,
  LifecycleResult,
  LifecycleTransition,
} from './auto-scaling-groups-types';
import { SecondsInput } from './TargetTrackingFields';
import { useGroupDialogChange } from './use-group-change';

const NAME_PATTERN = /^[A-Za-z0-9_/-]+$/;
const MIN_HEARTBEAT_SECONDS = 30;
const MAX_HEARTBEAT_SECONDS = 7200;
const DEFAULT_HEARTBEAT_SECONDS = 3600;
const MAX_NAME_LENGTH = 255;
const MAX_METADATA_LENGTH = 1023;
/** Printable ASCII, tabs and line breaks. */
const METADATA_PATTERN = /^[\t\n\r\x20-\x7e]*$/;

const TRANSITION_OPTIONS: Array<{ value: LifecycleTransition; label: string }> = [
  { value: 'autoscaling:EC2_INSTANCE_LAUNCHING', label: 'Instance launch' },
  { value: 'autoscaling:EC2_INSTANCE_TERMINATING', label: 'Instance terminate' },
];
const RESULT_OPTIONS: Array<{ value: LifecycleResult; label: string; description: string }> = [
  { value: 'ABANDON', label: 'ABANDON', description: 'A launching instance is terminated.' },
  { value: 'CONTINUE', label: 'CONTINUE', description: 'A launching instance goes into service.' },
];

interface HookDraft {
  name: string;
  transition: LifecycleTransition;
  heartbeatTimeout: string;
  defaultResult: LifecycleResult;
  notificationMetadata: string;
}

type HookErrors = Partial<Record<'name' | 'heartbeatTimeout' | 'notificationMetadata', string>>;

function toHookDraft(hook: LifecycleHookSummary | undefined): HookDraft {
  return {
    name: hook?.name ?? '',
    transition:
      (hook?.transition as LifecycleTransition | null | undefined) ??
      'autoscaling:EC2_INSTANCE_LAUNCHING',
    heartbeatTimeout: String(hook?.heartbeatTimeout ?? DEFAULT_HEARTBEAT_SECONDS),
    defaultResult: (hook?.defaultResult as LifecycleResult | null | undefined) ?? 'ABANDON',
    notificationMetadata: hook?.notificationMetadata ?? '',
  };
}

function validateHook(
  draft: HookDraft,
  hook: LifecycleHookSummary | undefined,
  takenNames: readonly string[],
): HookErrors {
  const errors: HookErrors = {};
  const name = draft.name.trim();
  const heartbeat = parseWholeNumber(draft.heartbeatTimeout);
  if (!name) errors.name = 'Enter a name for the lifecycle hook.';
  else if (name.length > MAX_NAME_LENGTH) {
    errors.name = 'The name must be no more than 255 characters.';
  } else if (!NAME_PATTERN.test(name)) {
    errors.name = 'Use only the letters A-Z and a-z, digits, hyphens, underscores and slashes.';
  } else if (takenNames.includes(name)) {
    errors.name = 'A lifecycle hook with this name already exists.';
  }
  if (
    heartbeat === null ||
    heartbeat < MIN_HEARTBEAT_SECONDS ||
    heartbeat > MAX_HEARTBEAT_SECONDS
  ) {
    errors.heartbeatTimeout = `Enter a whole number from ${MIN_HEARTBEAT_SECONDS} to ${MAX_HEARTBEAT_SECONDS}.`;
  }
  if (draft.notificationMetadata.length > MAX_METADATA_LENGTH) {
    errors.notificationMetadata = `The metadata must be no more than ${MAX_METADATA_LENGTH} characters.`;
  } else if (!METADATA_PATTERN.test(draft.notificationMetadata)) {
    errors.notificationMetadata = 'Use only letters, digits and symbols of the English keyboard.';
  } else if (hook?.notificationMetadata && draft.notificationMetadata === '') {
    // Left out of the call, the old metadata stays, and the API refuses an empty text
    errors.notificationMetadata =
      'Metadata can be changed but not removed. To remove it, delete the hook and create it again.';
  }
  return errors;
}

/** Call after validateHook found no errors. */
function toHookInput(draft: HookDraft): LifecycleHookInput {
  return {
    name: draft.name.trim(),
    transition: draft.transition,
    heartbeatTimeout: parseWholeNumber(draft.heartbeatTimeout) ?? DEFAULT_HEARTBEAT_SECONDS,
    defaultResult: draft.defaultResult,
    notificationMetadata: draft.notificationMetadata || undefined,
  };
}

/** Only the settings that differ from the loaded ones. */
function toHookChanges(draft: HookDraft, loaded: HookDraft): LifecycleHookChanges {
  const next = toHookInput(draft);
  return {
    transition: draft.transition === loaded.transition ? undefined : next.transition,
    heartbeatTimeout:
      draft.heartbeatTimeout === loaded.heartbeatTimeout ? undefined : next.heartbeatTimeout,
    defaultResult: draft.defaultResult === loaded.defaultResult ? undefined : next.defaultResult,
    notificationMetadata:
      draft.notificationMetadata === loaded.notificationMetadata
        ? undefined
        : next.notificationMetadata,
  };
}

interface LifecycleHookModalProps {
  groupName: string;
  /** Left out for a new hook. */
  hook?: LifecycleHookSummary;
  takenNames: readonly string[];
  onDismiss: () => void;
}

function LifecycleHookModal({ groupName, hook, takenNames, onDismiss }: LifecycleHookModalProps) {
  const isEdit = hook !== undefined;
  const [loaded] = useState(() => toHookDraft(hook));
  const [draft, setDraft] = useState(loaded);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const found = validateHook(draft, hook, takenNames);
  const errors = isSubmitted ? found : {};
  const {
    save,
    isSaving,
    error: saveError,
  } = useGroupDialogChange({
    change: (next: HookDraft) =>
      isEdit
        ? autoScalingGroupsApi.updateLifecycleHook(
            groupName,
            loaded.name,
            toHookChanges(next, loaded),
          )
        : autoScalingGroupsApi.createLifecycleHook(groupName, toHookInput(next)),
    success: `Successfully ${isEdit ? 'updated' : 'created'} lifecycle hook ${draft.name.trim()}.`,
    failure: `Failed to ${isEdit ? 'update' : 'create'} the lifecycle hook`,
    onDone: onDismiss,
  });

  function change(changes: Partial<HookDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function submit(): void {
    setIsSubmitted(true);
    if (!hasErrors(found)) save(draft);
  }

  return (
    <FormModal
      header={isEdit ? 'Edit lifecycle hook' : 'Create lifecycle hook'}
      saveLabel={isEdit ? 'Update' : 'Create'}
      saving={isSaving}
      error={saveError}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Lifecycle hook name" errorText={errors.name}>
          <Input
            value={draft.name}
            disabled={isEdit}
            onChange={({ detail }) => change({ name: detail.value })}
          />
        </FormField>
        <FormField
          label="Lifecycle transition"
          description="The instance waits at this point until the timeout ends or a program completes the action."
        >
          <Select
            options={TRANSITION_OPTIONS}
            selectedOption={
              TRANSITION_OPTIONS.find((option) => option.value === draft.transition) ?? null
            }
            onChange={({ detail }) =>
              change({ transition: detail.selectedOption.value as LifecycleTransition })
            }
          />
        </FormField>
        <FormField
          label="Heartbeat timeout"
          constraintText={`${MIN_HEARTBEAT_SECONDS} to ${MAX_HEARTBEAT_SECONDS} seconds.`}
          errorText={errors.heartbeatTimeout}
        >
          <SecondsInput
            value={draft.heartbeatTimeout}
            invalid={Boolean(errors.heartbeatTimeout)}
            onChange={(heartbeatTimeout) => change({ heartbeatTimeout })}
          />
        </FormField>
        <FormField label="Default result" description="What happens when the timeout ends.">
          <Select
            options={RESULT_OPTIONS}
            selectedOption={
              RESULT_OPTIONS.find((option) => option.value === draft.defaultResult) ?? null
            }
            onChange={({ detail }) =>
              change({ defaultResult: detail.selectedOption.value as LifecycleResult })
            }
          />
        </FormField>
        <FormField
          label="Notification metadata - optional"
          description="Sent with each message about the lifecycle action."
          errorText={errors.notificationMetadata}
        >
          <Textarea
            value={draft.notificationMetadata}
            onChange={({ detail }) => change({ notificationMetadata: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}

// Kept outside the component: the table compares the sorting functions by identity
const COLUMNS: TableProps.ColumnDefinition<LifecycleHookSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (hook) => hook.name,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'transition',
    header: 'Lifecycle transition',
    cell: (hook) => labelsOf(hook.transition ? [hook.transition] : [], TRANSITION_OPTIONS),
  },
  {
    id: 'defaultResult',
    header: 'Default result',
    cell: (hook) => hook.defaultResult ?? MISSING_VALUE,
  },
  {
    id: 'heartbeatTimeout',
    header: 'Heartbeat timeout',
    cell: (hook) => formatSeconds(hook.heartbeatTimeout),
  },
  {
    id: 'notificationMetadata',
    header: 'Notification metadata',
    cell: (hook) => hook.notificationMetadata ?? MISSING_VALUE,
  },
];

type OpenDialog = { type: 'create' } | { type: 'edit' | 'delete'; hook: LifecycleHookSummary };

/** "Lifecycle hooks" of the Instance management tab. */
export function LifecycleHooks({ group }: { group: AutoScalingGroupSummary }) {
  const hooks = useLifecycleHooks(group.name);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const deletion = useGroupMutation((name: string) =>
    autoScalingGroupsApi.deleteLifecycleHook(group.name, name),
  );
  const close = () => setDialog(null);

  return (
    <>
      <ResourceTable
        title="Lifecycle hooks"
        variant="container"
        query={hooks}
        getKey={(hook) => hook.name}
        getName={(hook) => hook.name}
        getSearchTexts={(hook) => [hook.name]}
        columnDefinitions={COLUMNS}
        emptyTitle="No lifecycle hooks"
        emptyDescription="This Auto Scaling group has no lifecycle hooks."
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <ButtonDropdown
              items={[
                { id: 'edit', text: 'Edit', disabled: !selected },
                { id: 'delete', text: 'Delete', disabled: !selected },
              ]}
              onItemClick={({ detail }) => {
                if (selected) setDialog({ type: detail.id as 'edit' | 'delete', hook: selected });
              }}
            >
              Actions
            </ButtonDropdown>
            <Button onClick={() => setDialog({ type: 'create' })}>Create lifecycle hook</Button>
          </SpaceBetween>
        )}
      />
      {dialog?.type === 'create' && (
        <LifecycleHookModal
          groupName={group.name}
          takenNames={(hooks.data ?? []).map((hook) => hook.name)}
          onDismiss={close}
        />
      )}
      {dialog?.type === 'edit' && (
        <LifecycleHookModal
          groupName={group.name}
          hook={dialog.hook}
          takenNames={[]}
          onDismiss={close}
        />
      )}
      {dialog?.type === 'delete' && (
        <DeleteResourceModal
          resourceType="lifecycle hook"
          name={dialog.hook.name}
          deletion={deletion}
          variables={dialog.hook.name}
          onDismiss={close}
        />
      )}
    </>
  );
}
