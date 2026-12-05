import { NotFoundState } from '../../../../components/NotFoundState';
import { rdsPaths } from '../../rds-paths';

export function OptionGroupNotFound({ name }: { name: string }) {
  return (
    <NotFoundState
      title="Option group not found"
      message={`The option group ${name} does not exist.`}
      backHref={rdsPaths.optionGroups}
      backText="Go to Option groups"
    />
  );
}
