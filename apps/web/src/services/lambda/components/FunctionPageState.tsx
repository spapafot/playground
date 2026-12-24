import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { isNotFound, type ApiError } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { lambdaPaths } from '../lambda-paths';
import type { FunctionDetail } from '../lambda-types';

interface FunctionPageStateProps {
  functionName: string;
  query: UseQueryResult<FunctionDetail, ApiError>;
  /** The form, with the function as it was when the page was opened. */
  children: (functionDetail: FunctionDetail) => ReactNode;
}

/** Loading, not-found and error states shared by the form pages under one function. */
export function FunctionPageState({ functionName, query, children }: FunctionPageStateProps) {
  const { error, refetch } = query;
  const functionDetail = freshData(query);
  // A later read that fails leaves the form and what the user typed
  if (functionDetail) {
    return <OpenedForm openedWith={functionDetail}>{children}</OpenedForm>;
  }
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
  return <LoadingState text="Loading function" />;
}
