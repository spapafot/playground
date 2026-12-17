import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { useFunction } from '../lambda-queries';
import type { FunctionDetail } from '../lambda-types';
import { FunctionPageState } from './FunctionPageState';

/** A form page whose fields start from the function in the URL. */
export function FunctionFormPage({
  children,
}: {
  children: (functionDetail: FunctionDetail) => ReactNode;
}) {
  const { name: functionName = '' } = useParams();
  const query = useFunction(functionName);
  return (
    <FunctionPageState functionName={functionName} query={query}>
      {children}
    </FunctionPageState>
  );
}
