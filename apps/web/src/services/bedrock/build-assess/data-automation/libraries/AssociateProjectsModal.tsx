import FormField from '@cloudscape-design/components/form-field';
import Multiselect from '@cloudscape-design/components/multiselect';
import { useState } from 'react';

import type { ApiError } from '../../../../../api/client';
import { FormModal } from '../../../../../components/FormModal';
import { useNotifications } from '../../../../../shell/notifications';
import { useProjects } from '../../build-assess-queries';
import type { ProjectSummary } from '../../build-assess-types';
import { useSetProjectLibrary } from './library-queries';

interface AssociateProjectsModalProps {
  library: { arn: string; name: string };
  onDismiss: () => void;
}

interface Failure {
  project: ProjectSummary;
  error: ApiError;
}

function describeTaken({ name, libraryArn }: ProjectSummary, chosenLibraryArn: string): string {
  return libraryArn === chosenLibraryArn
    ? `${name} uses this library already.`
    : `${name} uses another library now and is no longer chosen. Dissociate that one first.`;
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
  const [failures, setFailures] = useState<readonly Failure[]>([]);
  const chosen = projects.filter((project) => chosenArns.includes(project.arn));
  const free = chosen.filter((project) => project.libraryArn === null);
  // The list is read again after a save, so a project can turn out to be taken after it was chosen
  const taken = chosen.filter((project) => project.libraryArn !== null);
  const otherFailures = failures.filter(
    ({ project }) => !taken.some(({ arn }) => arn === project.arn),
  );
  const options = projects
    .filter((project) => project.libraryArn !== library.arn)
    .map((project) => ({
      value: project.arn,
      label: project.name,
      description: project.description ?? undefined,
      disabled: project.libraryArn !== null,
      disabledReason: 'This project uses another library. Dissociate that one first.',
    }));

  function fieldError(): string | undefined {
    if (taken.length > 0) {
      return taken.map((project) => describeTaken(project, library.arn)).join(' ');
    }
    return hasSubmitted && free.length === 0 ? 'Choose at least one project.' : undefined;
  }

  async function associate(selected: readonly ProjectSummary[]): Promise<void> {
    setIsSaving(true);
    const outcomes = await Promise.allSettled(
      selected.map((project) =>
        setProjectLibrary({ projectArn: project.arn, libraryArn: library.arn, loaded: null }),
      ),
    );
    setIsSaving(false);
    const failed = outcomes.flatMap((outcome, index) => {
      const project = selected[index];
      if (outcome.status === 'fulfilled' || !project) return [];
      return [{ project, error: outcome.reason as ApiError }];
    });
    const savedCount = selected.length - failed.length;
    if (savedCount > 0) {
      notify({
        type: 'success',
        content: `Library ${library.name} associated with ${countProjects(savedCount)}.`,
      });
    }
    if (failed.length === 0) {
      onDismiss();
      return;
    }
    setChosenArns(failed.map(({ project }) => project.arn));
    setFailures(failed);
  }

  function save(): void {
    setHasSubmitted(true);
    setFailures([]);
    if (free.length > 0) void associate(free);
  }

  return (
    <FormModal
      header="Associate projects"
      saveLabel="Associate project"
      saving={isSaving}
      error={
        otherFailures.length > 0
          ? {
              type: 'error',
              header: `Failed to associate ${countProjects(otherFailures.length)}`,
              content: otherFailures
                .map(({ project, error: { message } }) => `${project.name}: ${message}`)
                .join(' '),
            }
          : undefined
      }
      onSave={save}
      onDismiss={onDismiss}
    >
      <FormField
        label="Projects"
        description="Audio and video jobs of these projects use the custom vocabulary of the library."
        errorText={fieldError()}
      >
        <Multiselect
          selectedOptions={options.filter(({ value }) => free.some(({ arn }) => arn === value))}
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
