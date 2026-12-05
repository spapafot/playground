import { NotFoundState } from '../../../components/NotFoundState';
import { ecrPaths } from '../ecr-paths';

export function RepositoryNotFound({ name }: { name: string }) {
  return (
    <NotFoundState
      title="Repository not found"
      message={`The repository ${name} does not exist in this Region.`}
      backHref={ecrPaths.repositories}
      backText="Go to Repositories"
    />
  );
}
