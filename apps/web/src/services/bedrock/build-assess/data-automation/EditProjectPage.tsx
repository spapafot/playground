import Box from '@cloudscape-design/components/box';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../../api/fresh-data';
import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { changedFields } from '../../../../utils/changed-fields';
import { isMissingResource } from '../../bedrock-errors';
import { describeDocumentLists } from '../build-assess-format';
import { buildAssessPaths } from '../build-assess-paths';
import { buildAssessKeys, useProject, useUpdateProject } from '../build-assess-queries';
import type {
  DocumentOutputSettings,
  Project,
  ProjectInput,
  StandardOutputSettings,
} from '../build-assess-types';
import type { ProjectFormValues } from './project-form';
import { ProjectForm } from './ProjectForm';

/**
 * The two lists that a document needs. The API refuses a save that would leave one of them empty,
 * and the next save is then built from their new state. Every other setting is merged.
 */
function withDocumentLists(
  output: StandardOutputSettings,
  { granularity, textFormats }: DocumentOutputSettings,
): StandardOutputSettings {
  return { ...output, document: { ...output.document, granularity, textFormats } };
}

function EditProjectForm({ project }: { project: Project }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateProject = useUpdateProject();
  const detailsPath = buildAssessPaths.project(project.arn);
  // Kept from the start: a background refetch must not make a change from elsewhere look like the
  // user's own
  const [initialValues] = useState<ProjectFormValues>(() => ({
    name: project.name,
    description: project.description ?? '',
    standardOutput: project.standardOutput,
    // A project can hold one blueprint in two versions
    blueprintArns: [...new Set(project.blueprints.map((blueprint) => blueprint.arn))],
  }));
  const loadedProject = useLoadedState(buildAssessKeys.project(project.arn), project);
  const storedDocument = loadedProject.state.standardOutput.document;

  function submit(values: ProjectFormValues): void {
    const { standardOutput, blueprintArns } = initialValues;
    const changes = changedFields<Partial<ProjectInput>>(
      { description: initialValues.description, standardOutput, blueprintArns },
      {
        description:
          values.description === initialValues.description
            ? values.description
            : values.description.trim(),
        standardOutput: values.standardOutput,
        blueprintArns: values.blueprintArns,
      },
    );
    if (Object.keys(changes).length === 0) {
      navigate(detailsPath);
      return;
    }
    updateProject.mutate(
      {
        arn: project.arn,
        input: {
          ...changes,
          loaded: {
            standardOutput: withDocumentLists(standardOutput, storedDocument),
            blueprintArns,
          },
        },
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Project ${project.name} updated.` });
          navigate(detailsPath);
        },
        onError: (error) => loadedProject.reloadAfter(error),
      },
    );
  }

  return (
    <ProjectForm
      title="Edit project"
      initialValues={initialValues}
      nameReadOnly
      submitLabel="Save changes"
      isSubmitting={updateProject.isPending}
      saveError={saveFailure(updateProject.error, 'Failed to update project')?.content}
      changedAlert={
        loadedProject.hasChanged && (
          <ChangedElsewhereAlert setting="The document output">
            Saving again replaces the stored granularity and output format with those of this form.
            Stored now:
            <Box color="inherit">{describeDocumentLists(storedDocument).join(', ') || 'None'}</Box>
          </ChangedElsewhereAlert>
        )
      }
      onSubmit={submit}
      onCancel={() => navigate(detailsPath)}
    />
  );
}

/** Built without a capture: UpdateDataAutomationProject's description and configuration. */
export function EditProjectPage() {
  const { projectArn = '' } = useParams();
  const query = useProject(projectArn);
  const { error, refetch } = query;
  const project = freshData(query);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Project not found"
        message={`Project ${projectArn} does not exist in the emulator.`}
        backHref={buildAssessPaths.projects}
        backText="Go to Projects"
      />
    );
  }
  if (project) return <EditProjectForm project={project} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="project" onRetry={() => void refetch()} />
    );
  }
  return <LoadingState text="Loading project" />;
}
