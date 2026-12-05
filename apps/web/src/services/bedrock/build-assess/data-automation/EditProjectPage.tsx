import { useNavigate, useParams } from 'react-router-dom';

import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { buildAssessPaths } from '../build-assess-paths';
import { useProject, useUpdateProject } from '../build-assess-queries';
import type { Project } from '../build-assess-types';
import { type ProjectFormValues, toProjectInput } from './project-form';
import { ProjectForm } from './ProjectForm';
import { isMissingResource } from '../../bedrock-errors';

function EditProjectForm({ project }: { project: Project }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateProject = useUpdateProject();
  const detailsPath = buildAssessPaths.project(project.arn);

  function submit(values: ProjectFormValues): void {
    updateProject.mutate(
      { arn: project.arn, input: toProjectInput(values) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Project ${project.name} updated.` });
          navigate(detailsPath);
        },
        onError: (error) => reportError(error, `Failed to update project ${project.name}`),
      },
    );
  }

  return (
    <ProjectForm
      title="Edit project"
      initialValues={{
        name: project.name,
        description: project.description ?? '',
        standardOutput: project.standardOutput,
        blueprintArns: project.blueprints.map((blueprint) => blueprint.arn),
      }}
      nameReadOnly
      submitLabel="Save changes"
      isSubmitting={updateProject.isPending}
      onSubmit={submit}
      onCancel={() => navigate(detailsPath)}
    />
  );
}

/** Built without a capture: UpdateDataAutomationProject's description and configuration. */
export function EditProjectPage() {
  const { projectArn = '' } = useParams();
  const { data: project, error, isPending, refetch } = useProject(projectArn);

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
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="project" onRetry={() => void refetch()} />
    );
  }
  if (isPending || !project) return <LoadingState text="Loading project" />;
  return <EditProjectForm project={project} />;
}
