import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { buildAssessPaths, readPreselectedBlueprints } from '../build-assess-paths';
import { useCreateProject } from '../build-assess-queries';
import { initialProjectValues, type ProjectFormValues, toProjectInput } from './project-form';
import { ProjectForm } from './ProjectForm';

/** Built without a capture. "Add to a new project" opens it with blueprints chosen. */
export function CreateProjectPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createProject = useCreateProject();
  const [initialValues] = useState(() =>
    initialProjectValues(readPreselectedBlueprints(searchParams)),
  );

  function submit(values: ProjectFormValues): void {
    createProject.mutate(
      { name: values.name, ...toProjectInput(values) },
      {
        onSuccess: (project) => {
          notify({ type: 'success', content: `Project ${project.name} created.` });
          navigate(buildAssessPaths.project(project.arn));
        },
        onError: (error) => reportError(error, 'Failed to create project'),
      },
    );
  }

  return (
    <ProjectForm
      title="Create project"
      initialValues={initialValues}
      submitLabel="Create project"
      isSubmitting={createProject.isPending}
      onSubmit={submit}
      onCancel={() => navigate(buildAssessPaths.projects)}
    />
  );
}
