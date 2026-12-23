import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ecrPaths } from '../ecr-paths';
import { useCreationTemplate } from './creation-templates-queries';
import { CreationTemplateForm } from './CreationTemplateForm';

export function EditCreationTemplatePage() {
  const { prefix = '' } = useParams();
  const { data: template, error, refetch } = useCreationTemplate(prefix);
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Creation template not found"
        message={`There is no repository creation template for the prefix ${prefix}.`}
        backHref={ecrPaths.creationTemplates}
        backText="Go to repository creation templates"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="creation template"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!template) return <LoadingState text="Loading creation template" />;
  return <CreationTemplateForm template={template} />;
}
