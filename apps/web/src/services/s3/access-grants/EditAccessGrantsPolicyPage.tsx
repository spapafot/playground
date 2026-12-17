import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';

import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { PolicyForm } from '../shared/PolicyForm';
import { accessGrantsPaths } from './access-grants-paths';
import { useAccessGrantsInstance, usePutAccessGrantsPolicy } from './access-grants-queries';

function PolicyContent() {
  const { data: instance, error, refetch } = useAccessGrantsInstance();
  const putPolicy = usePutAccessGrantsPolicy();

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="S3 Access Grants instance"
        onRetry={() => void refetch()}
      />
    );
  }
  if (instance === undefined) return <LoadingState text="Loading S3 Access Grants instance" />;
  if (instance === null) {
    return (
      <NotFoundState
        title="No S3 Access Grants instance"
        message="Create an S3 Access Grants instance before you edit its policy."
        backHref={accessGrantsPaths.overview}
        backText="Open S3 Access Grants"
      />
    );
  }
  return (
    <PolicyForm
      title="Resource policy"
      description="The resource policy, written in JSON, shares the S3 Access Grants instance with other accounts."
      arnLabel="S3 Access Grants instance ARN"
      arn={instance.arn}
      policy={instance.policy}
      mutation={putPolicy}
      returnPath={accessGrantsPaths.tab('permissions')}
    />
  );
}

export function EditAccessGrantsPolicyPage() {
  return (
    <ContentLayout header={<Header variant="h1">Edit resource policy</Header>}>
      <PolicyContent />
    </ContentLayout>
  );
}
