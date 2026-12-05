import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { customizationPaths } from '../customization-paths';

interface OutputModelLinkProps {
  job: { status: string | null; customModelArn: string | null; customModelName: string | null };
}

/**
 * The emulator names a job's output model while the job runs, before the model exists, so the
 * name links to the model only once the job has completed.
 */
export function OutputModelLink({ job }: OutputModelLinkProps) {
  if (!job.customModelName) return <>{EMPTY_VALUE}</>;
  if (job.status !== 'Completed' || !job.customModelArn) return <>{job.customModelName}</>;
  return (
    <RouterLink href={customizationPaths.model(job.customModelArn)}>
      {job.customModelName}
    </RouterLink>
  );
}
