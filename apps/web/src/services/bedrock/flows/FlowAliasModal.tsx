import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure, useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { changedFields } from '../../../utils/changed-fields';
import { hasErrors } from '../components/form-errors';
import { validateFlowDescription, validateFlowName } from './flow-form';
import { flowKeys, useCreateFlowAlias, useFlowVersions, useUpdateFlowAlias } from './flow-queries';
import type { FlowAlias } from './flow-types';
import { FlowNameFields } from './FlowNameFields';

interface AliasDraft {
  name: string;
  description: string;
  publishesVersion: boolean;
  /** Empty until a version is chosen. */
  version: string;
}

function validateAlias(draft: AliasDraft, opened?: Pick<AliasDraft, 'name' | 'description'>) {
  return {
    name: draft.name === opened?.name ? undefined : validateFlowName(draft.name),
    description:
      draft.description === opened?.description
        ? undefined
        : validateFlowDescription(draft.description),
    version: draft.publishesVersion || draft.version ? undefined : 'Choose a version.',
  };
}

interface AliasFieldsProps {
  flowId: string;
  draft: AliasDraft;
  errors: ReturnType<typeof validateAlias> | null;
  /** False while the draft of the flow is not prepared, which a version needs. */
  canPublish: boolean;
  onChange: (changes: Partial<AliasDraft>) => void;
}

function AliasFields({ flowId, draft, errors, canPublish, onChange }: AliasFieldsProps) {
  const versions = useFlowVersions(flowId);
  const options = (versions.data ?? []).map(({ version }) => ({
    value: version,
    label: `Version ${version}`,
  }));
  return (
    <SpaceBetween size="l">
      <FlowNameFields values={draft} errors={errors} onChange={onChange} />
      <FormField label="Associate a version">
        <RadioGroup
          value={draft.publishesVersion ? 'new' : 'existing'}
          items={[
            {
              value: 'new',
              label: 'Create a new version and associate it to this alias',
              description: canPublish
                ? undefined
                : 'Not available: the working draft of the flow is not prepared.',
              disabled: !canPublish,
            },
            { value: 'existing', label: 'Use an existing version to associate this alias' },
          ]}
          onChange={({ detail }) => onChange({ publishesVersion: detail.value === 'new' })}
        />
      </FormField>
      {!draft.publishesVersion && (
        <FormField label="Version" errorText={errors?.version}>
          <Select
            selectedOption={
              draft.version ? { value: draft.version, label: `Version ${draft.version}` } : null
            }
            options={options}
            placeholder="Choose a version"
            statusType={versions.isPending ? 'loading' : versions.error ? 'error' : 'finished'}
            loadingText="Loading versions"
            errorText="The versions could not be loaded."
            empty="No versions"
            onChange={({ detail }) => onChange({ version: detail.selectedOption.value ?? '' })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

interface AliasModalProps {
  flowId: string;
  canPublish: boolean;
  onDismiss: () => void;
}

/** "Create alias", built without a capture. Mount it only while it is open. */
export function CreateFlowAliasModal({ flowId, canPublish, onDismiss }: AliasModalProps) {
  const { notify } = useNotifications();
  const createAlias = useCreateFlowAlias(flowId);
  const [draft, setDraft] = useState<AliasDraft>({
    name: '',
    description: '',
    publishesVersion: canPublish,
    version: '',
  });
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateAlias(draft);

  function create(): void {
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    createAlias.mutate(
      {
        name: draft.name,
        description: draft.description.trim() || undefined,
        version: draft.publishesVersion ? undefined : draft.version,
      },
      {
        onSuccess: ({ name, version }) => {
          notify({ type: 'success', content: `Alias ${name} created for version ${version}.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Create alias"
      saveLabel="Create alias"
      saving={createAlias.isPending}
      error={dialogFailure(createAlias.error, 'Failed to create alias')}
      onSave={create}
      onDismiss={onDismiss}
    >
      <AliasFields
        flowId={flowId}
        draft={draft}
        errors={hasSubmitted ? errors : null}
        canPublish={canPublish}
        onChange={(changes) => setDraft((current) => ({ ...current, ...changes }))}
      />
    </FormModal>
  );
}

/** "Edit alias", built without a capture. Mount it only while it is open. */
export function EditFlowAliasModal({
  flowId,
  alias,
  canPublish,
  onDismiss,
}: AliasModalProps & { alias: FlowAlias }) {
  const { notify } = useNotifications();
  const updateAlias = useUpdateFlowAlias(flowId, alias.id);
  // A refetch while the dialog is open must not count as what the user saw
  const [opened] = useState({
    name: alias.name,
    description: alias.description ?? '',
    version: alias.version,
  });
  const loadedAliases = useLoadedState(flowKeys.aliases(flowId), [alias]);
  const loadedVersion =
    loadedAliases.state.find(({ id }) => id === alias.id)?.version ?? opened.version;
  const [draft, setDraft] = useState<AliasDraft>({ ...opened, publishesVersion: false });
  const errors = validateAlias(draft, opened);

  function save(): void {
    if (hasErrors(errors)) return;
    const { name, description, version } = draft;
    const changes = {
      ...changedFields(opened, { name, description, version }),
      ...(draft.publishesVersion && { version: null }),
    };
    if (Object.keys(changes).length === 0) {
      onDismiss();
      return;
    }
    updateAlias.mutate(
      { ...changes, ...(changes.version !== undefined && { loaded: { version: loadedVersion } }) },
      {
        onSuccess: (saved) => {
          notify({ type: 'success', content: `Alias ${saved.name} updated.` });
          onDismiss();
        },
        onError: (error) => loadedAliases.reloadAfter(error),
      },
    );
  }

  return (
    <FormModal
      header="Edit alias"
      saveLabel="Save"
      saving={updateAlias.isPending}
      error={saveFailure(updateAlias.error, 'Failed to update alias')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <AliasFields
          flowId={flowId}
          draft={draft}
          errors={errors}
          canPublish={canPublish}
          onChange={(changes) => setDraft((current) => ({ ...current, ...changes }))}
        />
        {loadedAliases.hasChanged && (
          <ChangedElsewhereAlert setting="The version of the alias">
            {`The alias points to version ${loadedVersion} now. Saving again replaces it.`}
          </ChangedElsewhereAlert>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
