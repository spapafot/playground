import { NotFoundState } from '../../../../components/NotFoundState';
import { rdsPaths } from '../../rds-paths';

export function ParameterGroupNotFound({ name }: { name: string }) {
  return (
    <NotFoundState
      title="Parameter group not found"
      message={`The parameter group ${name} does not exist.`}
      backHref={rdsPaths.parameterGroups}
      backText="Go to Parameter groups"
    />
  );
}
