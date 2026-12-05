import { NotFoundState } from '../../../../components/NotFoundState';
import { rdsPaths } from '../../rds-paths';

export function SubnetGroupNotFound({ name }: { name: string }) {
  return (
    <NotFoundState
      title="Subnet group not found"
      message={`The DB subnet group ${name} does not exist.`}
      backHref={rdsPaths.subnetGroups}
      backText="Go to Subnet groups"
    />
  );
}
