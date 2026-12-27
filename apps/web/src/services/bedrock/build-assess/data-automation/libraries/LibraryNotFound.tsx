import { NotFoundState } from '../../../../../components/NotFoundState';
import { buildAssessPaths } from '../../build-assess-paths';

export function LibraryNotFound({ arn }: { arn: string }) {
  return (
    <NotFoundState
      title="Library not found"
      message={`Library ${arn} does not exist in the emulator.`}
      backHref={buildAssessPaths.libraries}
      backText="Go to Libraries"
    />
  );
}
