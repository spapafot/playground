import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { dhcpOptionSetPaths } from '../vpc-paths';
import { dhcpOptionSetActions } from './dhcp-option-set-actions';
import { useDhcpOptionSet } from './dhcp-option-sets-queries';

const ID_LABEL = 'DHCP option set ID';

export function DhcpOptionSetDetailPage() {
  const { dhcpOptionsId = '' } = useParams();
  const navigate = useNavigate();
  const optionSet = useDhcpOptionSet(dhcpOptionsId);
  const actions = dhcpOptionSetActions(() => navigate(dhcpOptionSetPaths.list));
  return (
    <ResourceDetailLayout
      id={dhcpOptionsId}
      resourceType="DHCP option set"
      query={optionSet}
      listHref={dhcpOptionSetPaths.list}
      listTitle="DHCP option sets"
      actions={<ResourceActions resource={optionSet.data} actions={actions} />}
    >
      {(options) => (
        <SpaceBetween size="l">
          <DetailsContainer
            items={[
              {
                label: ID_LABEL,
                value: <CopyableValue label={ID_LABEL} value={options.dhcpOptionsId} />,
              },
              { label: 'Domain name', value: formatValue(options.domainName) },
              {
                label: 'Domain name servers',
                value: formatValue(options.domainNameServers.join(', ')),
              },
              {
                label: 'IPv6 preferred lease time',
                value:
                  options.ipv6PreferredLeaseTime === null
                    ? MISSING_VALUE
                    : `${options.ipv6PreferredLeaseTime} seconds`,
              },
              { label: 'NTP servers', value: formatValue(options.ntpServers.join(', ')) },
              {
                label: 'NetBIOS name servers',
                value: formatValue(options.netbiosNameServers.join(', ')),
              },
              { label: 'NetBIOS node type', value: options.netbiosNodeType ?? MISSING_VALUE },
              { label: 'Owner ID', value: formatValue(options.ownerId) },
            ]}
          />
          <DetailTabs
            ariaLabel="DHCP option set details tabs"
            tabs={[
              {
                id: 'tags',
                label: 'Tags',
                content: (
                  <TagsTab
                    resourceId={options.dhcpOptionsId}
                    tags={options.tags}
                    invalidates={['dhcp-option-sets']}
                  />
                ),
              },
            ]}
          />
        </SpaceBetween>
      )}
    </ResourceDetailLayout>
  );
}
