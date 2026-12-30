import { NotFoundState } from '../../../components/NotFoundState';
import { route53Paths } from '../route53-paths';

export function ZoneNotFound({ zoneId }: { zoneId: string }) {
  return (
    <NotFoundState
      title="Hosted zone not found"
      message={`The hosted zone ${zoneId} does not exist.`}
      backHref={route53Paths.hostedZones}
      backText="Go to Hosted zones"
    />
  );
}
