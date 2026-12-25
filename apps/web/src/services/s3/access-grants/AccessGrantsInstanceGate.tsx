import type { ReactNode } from 'react';

import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFormQuery } from '../shared/use-form-query';
import { accessGrantsPaths } from './access-grants-paths';
import { useAccessGrantsInstance } from './access-grants-queries';
import type { AccessGrantsInstance } from './access-grants-types';

interface AccessGrantsInstanceGateProps {
  /** What the page does, for "Create an S3 Access Grants instance before you ...". */
  action: string;
  children: (instance: AccessGrantsInstance) => ReactNode;
}

/** Shows a form of S3 Access Grants only once the instance it belongs to exists. */
export function AccessGrantsInstanceGate({ action, children }: AccessGrantsInstanceGateProps) {
  const { data: instance, error, refetch } = useFormQuery(useAccessGrantsInstance());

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
        message={`Create an S3 Access Grants instance before you ${action}.`}
        backHref={accessGrantsPaths.overview}
        backText="Open S3 Access Grants"
      />
    );
  }
  return children(instance);
}
