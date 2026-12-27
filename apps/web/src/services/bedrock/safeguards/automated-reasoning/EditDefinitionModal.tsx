import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { freshData } from '../../../../api/fresh-data';
import { useEditForm } from '../../../../api/use-edit-form';
import { saveFailure } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../../components/FormModal';
import { JsonBlock } from '../../../../components/JsonBlock';
import { JsonEditor } from '../../../../components/JsonEditor';
import { LoadingState } from '../../../../components/LoadingState';
import { OpenedForm } from '../../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import {
  policyKeys,
  usePolicyDefinition,
  useStartBuildWorkflow,
  useUpdatePolicyDefinition,
} from '../safeguards-queries';
import type { PolicyDefinition, PolicyDefinitionInput } from '../safeguards-types';
import { definitionText, parsePolicyDefinition } from './policy-form';

const EDITOR_HEIGHT_PX = 420;
/** Bedrock can refuse a build while another one runs. */
const BUILD_RUNNING_CODE = 'ResourceInUseException';

interface EditDefinitionModalProps {
  policy: { id: string; name: string };
  onDismiss: () => void;
}

function parseText(text: string): { definition?: PolicyDefinitionInput; error?: string } {
  try {
    return { definition: parsePolicyDefinition(text, 'The text') };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

function EditDefinitionForm({
  policy,
  opened,
  onDismiss,
}: EditDefinitionModalProps & { opened: PolicyDefinition }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateDefinition = useUpdatePolicyDefinition(policy.id);
  const startBuild = useStartBuildWorkflow();
  const form = useEditForm(policyKeys.definition(policy.id), opened, (definition) => ({
    text: definitionText(definition),
  }));
  const [parseError, setParseError] = useState<string>();

  /** The results and the tests of a policy belong to a build, so the new rules need one. */
  async function build(): Promise<void> {
    const saved = `The definition of ${policy.name} was saved.`;
    try {
      await startBuild.mutateAsync({ policyId: policy.id, build: { type: 'IMPORT_POLICY' } });
      notify({ type: 'success', content: `${saved} Its build has started.` });
    } catch (error) {
      const buildError = error as ApiError;
      if (buildError.code === BUILD_RUNNING_CODE) {
        notify({
          type: 'warning',
          content: `${saved} Another build is running. Choose "Build definition" when it has ended.`,
        });
      } else {
        notify({ type: 'success', content: saved });
        reportError(buildError, 'Failed to start the policy build');
      }
    }
    onDismiss();
  }

  function save(): void {
    const { definition, error } = parseText(form.values.text);
    setParseError(error);
    if (!definition) return;
    if (form.values.text === form.opened.text) {
      onDismiss();
      return;
    }
    updateDefinition.mutate(
      { definition, loaded: form.state },
      { onSuccess: () => void build(), onError: (error) => form.reloadAfter(error) },
    );
  }

  return (
    <FormModal
      size="large"
      header="Edit definition"
      saving={updateDefinition.isPending || startBuild.isPending}
      error={saveFailure(updateDefinition.error, 'Failed to save the definition')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          stretch
          label="Definition"
          description="The types, variables and rules of the working draft. Saving starts a build."
          constraintText="A rule ID has 12 characters, A-Z and 0-9, and starts with a letter."
        >
          <JsonEditor
            ariaLabel="Policy definition"
            height={EDITOR_HEIGHT_PX}
            value={form.values.text}
            errorText={parseError}
            onChange={(text) => form.change({ text })}
          />
        </FormField>
        {form.hasChanged && (
          <ChangedElsewhereAlert setting="The definition">
            Saving again replaces the definition that is stored now.
            <ExpandableSection headerText="Stored definition">
              <JsonBlock text={form.opened.text} label="Stored definition" />
            </ExpandableSection>
          </ChangedElsewhereAlert>
        )}
      </SpaceBetween>
    </FormModal>
  );
}

/** "Edit definition" as JSON, built without a capture. Mount it only while it is open. */
export function EditDefinitionModal({ policy, onDismiss }: EditDefinitionModalProps) {
  const query = usePolicyDefinition(policy.id);
  const definition = freshData(query);
  if (definition) {
    return (
      <OpenedForm openedWith={definition}>
        {(opened) => <EditDefinitionForm policy={policy} opened={opened} onDismiss={onDismiss} />}
      </OpenedForm>
    );
  }
  return (
    <Modal
      visible
      size="large"
      header="Edit definition"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
    >
      {query.error ? (
        <ResourceErrorAlert
          error={query.error}
          resourceLabel="definition"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <LoadingState text="Loading definition" />
      )}
    </Modal>
  );
}
