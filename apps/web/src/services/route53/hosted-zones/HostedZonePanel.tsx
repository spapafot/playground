import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useHostedZone } from '../route53-queries';
import type { HostedZone } from '../route53-types';
import { HostedZoneNameServers } from './HostedZoneNameServers';

/** The side panel of the list. The name servers and the VPCs come with the zone itself. */
export function HostedZonePanel({ zone }: { zone: HostedZone }) {
  const { data: detail, error, refetch } = useHostedZone(zone.id);
  const loading = <LoadingState text="Loading" />;

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="hosted zone"
          onRetry={() => void refetch()}
        />
      )}
      <KeyValuePairs
        columns={1}
        items={[
          {
            label: 'Hosted zone name',
            value: <CopyableValue label="Hosted zone name" value={zone.name} />,
          },
          {
            label: 'Hosted zone ID',
            value: <CopyableValue label="Hosted zone ID" value={zone.id} />,
          },
          { label: 'Description', value: zone.description ?? EMPTY_VALUE },
          { label: 'Type', value: zone.isPrivate ? 'Private hosted zone' : 'Public hosted zone' },
          { label: 'Record count', value: zone.recordCount },
          ...(zone.isPrivate
            ? [
                {
                  label: 'Associated VPCs',
                  value: detail
                    ? detail.vpcs.map(({ vpcId, region }) => (
                        <div key={`${region}/${vpcId}`}>
                          {vpcId} | {region}
                        </div>
                      ))
                    : loading,
                },
              ]
            : [
                {
                  label: 'Name servers',
                  value: detail ? (
                    <HostedZoneNameServers nameServers={detail.nameServers} />
                  ) : (
                    loading
                  ),
                },
              ]),
        ]}
      />
    </SpaceBetween>
  );
}
