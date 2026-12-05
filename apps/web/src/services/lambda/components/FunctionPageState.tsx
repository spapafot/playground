import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { isNotFound, type ApiError } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { lambdaPaths } from '../lambda-paths';
import type { FunctionDetail } from '../lambda-types';

interface FunctionPageStateProps {
  functionName: string;
  query: UseQueryResult<FunctionDetail, ApiError>;
  /** Rendered once the function is loaded. */
  children: (functionDetail: FunctionDetail) => ReactNode;
}

/** Loading, not-found and error states shared by the pages under one function. */
export function FunctionPageState({ functionName, query, children }: FunctionPageStateProps) {
  const { data, error, isPending, refetch } = query;
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Function not found"
        message={`The function ${functionName} does not exist.`}
        backHref={lambdaPaths.functions}
        backText="Go to Event Functions"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="function" onRetry={() => void refetch()} />
    );
  }
  if (isPending || !data) return <LoadingState text="Loading function" />;
  return <>{children(data)}</>;
}
