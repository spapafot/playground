import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useAddBlueprintsToProject, useProjects } from '../build-assess-queries';

interface AddToProjectModalProps {
  blueprints: readonly { arn: string; name: string }[];
  onDismiss: () => void;
  onAdded: () => void;
}

/** Built without a capture: "Add to project" > "Add to an existing project". */
export function AddToProjectModal({ blueprints, onDismiss, onAdded }: AddToProjectModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: projects, isPending, error } = useProjects();
  const addBlueprints = useAddBlueprintsToProject();
  const [projectArn, setProjectArn] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const project = (projects ?? []).find((candidate) => candidate.arn === projectArn);

  function confirm(): void {
    setHasSubmitted(true);
    if (!project) return;
    addBlueprints.mutate(
      { projectArn: project.arn, blueprintArns: blueprints.map((blueprint) => blueprint.arn) },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content:
              blueprints.length === 1
                ? `Blueprint ${blueprints[0]?.name ?? ''} added to project ${project.name}.`
                : `${blueprints.length} blueprints added to project ${project.name}.`,
          });
          onAdded();
          onDismiss();
        },
        onError: (mutationError) =>
          reportError(mutationError, `Failed to add blueprints to project ${project.name}`),
      },
    );
  }

  return (
    <Modal
      visible
      onDismiss={onDismiss}
      header="Add to project"
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={addBlueprints.isPending} onClick={confirm}>
              Add to project
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <FormField
        label="Project"
        description="The project's custom output gets the selected blueprints."
        errorText={hasSubmitted && !project ? 'Choose a project.' : undefined}
      >
        <Select
          selectedOption={project ? { value: project.arn, label: project.name } : null}
          onChange={({ detail }) => setProjectArn(detail.selectedOption.value ?? null)}
          options={(projects ?? []).map((candidate) => ({
            value: candidate.arn,
            label: candidate.name,
            description: candidate.description ?? undefined,
          }))}
          placeholder="Choose a project"
          statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
          loadingText="Loading projects"
          errorText="The projects could not be loaded."
          empty="No projects"
          filteringType="auto"
        />
      </FormField>
    </Modal>
  );
}
