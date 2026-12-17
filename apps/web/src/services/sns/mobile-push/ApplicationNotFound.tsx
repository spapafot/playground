import { NotFoundState } from '../../../components/NotFoundState';
import { snsPaths } from '../sns-paths';

export function ApplicationNotFound({ applicationArn }: { applicationArn: string }) {
  return (
    <NotFoundState
      title="Platform application not found"
      message={`The platform application ${applicationArn} does not exist.`}
      backHref={snsPaths.platformApplications}
      backText="Back to Platform applications"
    />
  );
}
