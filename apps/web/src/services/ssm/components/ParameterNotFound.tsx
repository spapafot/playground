import { NotFoundState } from '../../../components/NotFoundState';
import { ssmPaths } from '../ssm-paths';

export function ParameterNotFound({ name }: { name: string }) {
  return (
    <NotFoundState
      title="Parameter not found"
      message={`The parameter ${name} does not exist in this Region.`}
      backHref={ssmPaths.parameters}
      backText="Go to Parameter Store"
    />
  );
}
