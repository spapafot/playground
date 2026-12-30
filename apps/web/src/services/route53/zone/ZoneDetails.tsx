import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import { useNavigate } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { vpcPaths } from '../../vpc/vpc-paths';
import { HostedZoneNameServers } from '../hosted-zones/HostedZoneNameServers';
import { tierLabel } from '../route53-format';
import { route53Paths } from '../route53-paths';
import type { HostedZoneDetail } from '../route53-types';

/** Built with a click on "Hosted zone details", as in the console. */
export function ZoneDetails({ zone }: { zone: HostedZoneDetail }) {
  const navigate = useNavigate();
  return (
    <ExpandableSection
      variant="container"
      headerText="Hosted zone details"
      headerActions={
        <Button onClick={() => navigate(route53Paths.editHostedZone(zone.id))}>
          Edit hosted zone
        </Button>
      }
    >
      <KeyValuePairs
        columns={3}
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
          { label: 'Tier', value: tierLabel(zone.tier) },
          { label: 'Change history', value: zone.changeHistory.isEnabled ? 'Enabled' : 'Disabled' },
          ...(zone.isPrivate
            ? [
                {
                  label: 'Public DNS fallback',
                  value: zone.isPublicDnsFallbackEnabled ? 'Enabled' : 'Disabled',
                },
                {
                  label: 'Associated VPCs',
                  value: zone.vpcs.map(({ vpcId, region }) => (
                    <div key={`${region}/${vpcId}`}>
                      <RouterLink href={vpcPaths.vpc(vpcId)}>{vpcId}</RouterLink> | {region}
                    </div>
                  )),
                },
              ]
            : [
                {
                  label: 'Name servers',
                  value: <HostedZoneNameServers nameServers={zone.nameServers} />,
                },
              ]),
        ]}
      />
    </ExpandableSection>
  );
}
