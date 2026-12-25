import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../../api/fresh-data';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { changedFields } from '../../../../utils/changed-fields';
import { isMissingResource } from '../../bedrock-errors';
import { buildAssessPaths } from '../build-assess-paths';
import { useProject, useUpdateProject } from '../build-assess-queries';
import type { Project, ProjectInput } from '../build-assess-types';
import type { ProjectFormValues } from './project-form';
import { ProjectForm } from './ProjectForm';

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
    blueprintArns: project.blueprints.map((blueprint) => blueprint.arn),
  }));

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
      { arn: project.arn, input: { ...changes, loaded: { standardOutput, blueprintArns } } },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Project ${project.name} updated.` });
          navigate(detailsPath);
        },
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
      saveError={updateProject.error?.message}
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
