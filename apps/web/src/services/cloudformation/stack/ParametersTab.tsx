import { useStack } from '../cloudformation-queries';
import type { StackDetail } from '../cloudformation-types';
import { ParametersTable } from '../components/ParametersTable';

export function ParametersTab({ stack }: { stack: StackDetail }) {
  const { error, isFetching, refetch } = useStack(stack.id);
  return <ParametersTable source={{ data: stack.parameters, error, isFetching, refetch }} />;
}
