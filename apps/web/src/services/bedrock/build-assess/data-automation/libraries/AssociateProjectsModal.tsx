import FormField from '@cloudscape-design/components/form-field';
import Multiselect from '@cloudscape-design/components/multiselect';
import { useState } from 'react';

import type { ApiError } from '../../../../../api/client';
import { FormModal } from '../../../../../components/FormModal';
import { type FailureMessage, useNotifications } from '../../../../../shell/notifications';
import { useProjects } from '../../build-assess-queries';
import type { ProjectSummary } from '../../build-assess-types';
import { useSetProjectLibrary } from './library-queries';

interface AssociateProjectsModalProps {
  library: { arn: string; name: string };
  onDismiss: () => void;
}

function countProjects(count: number): string {
  return count === 1 ? '1 project' : `${count} projects`;
}

/**
 * Built without a capture. A project can use one library, so a project with another one can't be
 * chosen: it has to give that one up first. Mount it only while it is open.
 */
export function AssociateProjectsModal({ library, onDismiss }: AssociateProjectsModalProps) {
  const { notify } = useNotifications();
  const { data: projects = [], isPending, error } = useProjects();
  const { mutateAsync: setProjectLibrary } = useSetProjectLibrary();
  const [chosenArns, setChosenArns] = useState<readonly string[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [failure, setFailure] = useState<FailureMessage>();
  const options = projects
    .filter((project) => project.libraryArn !== library.arn)
    .map((project) => ({
      value: project.arn,
      label: project.name,
      description: project.description ?? undefined,
      disabled: project.libraryArn !== null,
      disabledReason: 'This project uses another library. Dissociate that one first.',
    }));

  async function associate(chosen: readonly ProjectSummary[]): Promise<void> {
    setIsSaving(true);
    const outcomes = await Promise.allSettled(
      chosen.map((project) =>
        setProjectLibrary({ projectArn: project.arn, libraryArn: library.arn, loaded: null }),
      ),
    );
    setIsSaving(false);
    const failures = outcomes.flatMap((outcome, index) => {
      const project = chosen[index];
      if (outcome.status === 'fulfilled' || !project) return [];
      return [{ project, message: (outcome.reason as ApiError).message }];
    });
    const savedCount = chosen.length - failures.length;
    if (savedCount > 0) {
      notify({
        type: 'success',
        content: `Library ${library.name} associated with ${countProjects(savedCount)}.`,
      });
    }
    if (failures.length === 0) {
      onDismiss();
      return;
    }
    setChosenArns(failures.map(({ project }) => project.arn));
    setFailure({
      type: 'error',
      header: `Failed to associate ${countProjects(failures.length)}`,
      content: failures.map(({ project, message }) => `${project.name}: ${message}`).join(' '),
    });
  }

  function save(): void {
    setHasSubmitted(true);
    setFailure(undefined);
    const chosen = projects.filter((project) => chosenArns.includes(project.arn));
    if (chosen.length > 0) void associate(chosen);
  }

  return (
    <FormModal
      header="Associate projects"
      saveLabel="Associate project"
      saving={isSaving}
      error={failure}
      onSave={save}
      onDismiss={onDismiss}
    >
      <FormField
        label="Projects"
        description="Audio and video jobs of these projects use the custom vocabulary of the library."
        errorText={
          hasSubmitted && chosenArns.length === 0 ? 'Choose at least one project.' : undefined
        }
      >
        <Multiselect
          selectedOptions={options.filter((option) => chosenArns.includes(option.value))}
          options={options}
          onChange={({ detail }) =>
            setChosenArns(detail.selectedOptions.flatMap(({ value }) => (value ? [value] : [])))
          }
          placeholder="Choose projects"
          ariaLabel="Projects"
          filteringType="auto"
          statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
          loadingText="Loading projects"
          errorText="The projects could not be loaded."
          empty="No projects"
          deselectAriaLabel={(option) => `Remove ${option.label ?? option.value ?? ''}`}
        />
      </FormField>
    </FormModal>
  );
}
