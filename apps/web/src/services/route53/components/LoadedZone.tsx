import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useHostedZone } from '../route53-queries';
import type { HostedZoneDetail } from '../route53-types';
import { ZoneNotFound } from './ZoneNotFound';

/** The hosted zone of the address, or what the page shows while there is none. */
export function LoadedZone({ children }: { children: (zone: HostedZoneDetail) => ReactNode }) {
  const { zoneId = '' } = useParams();
  const { data: zone, error, refetch } = useHostedZone(zoneId);

  if (isNotFound(error)) return <ZoneNotFound zoneId={zoneId} />;
  if (error && !zone) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="hosted zone"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!zone) return <LoadingState text="Loading hosted zone" />;
  return children(zone);
}
