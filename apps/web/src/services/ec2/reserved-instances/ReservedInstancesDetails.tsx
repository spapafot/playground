import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Tabs from '@cloudscape-design/components/tabs';

import { CopyableValue } from '../../../components/CopyableValue';
import { TagsTable } from '../../../components/TagsTable';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatDetailDate, formatStateLabel, formatValue } from '../ec2-format';
import { MarketplaceListingsTab } from './MarketplaceListingsTab';
import { formatPrice, termLabel } from './reserved-instances-rules';
import type { ReservedInstances } from './reserved-instances-types';

const DETAIL_COLUMNS = 4;

function DetailsTab({ reserved }: { reserved: ReservedInstances }) {
  return (
    <KeyValuePairs
      columns={DETAIL_COLUMNS}
      items={[
        {
          label: 'Reserved Instances ID',
          value: (
            <CopyableValue label="Reserved Instances ID" value={reserved.reservedInstancesId} />
          ),
        },
        { label: 'State', value: <Ec2StateIndicator state={reserved.state} /> },
        { label: 'Instance type', value: formatValue(reserved.instanceType) },
        { label: 'Instance count', value: reserved.instanceCount },
        { label: 'Scope', value: formatValue(reserved.scope) },
        { label: 'Availability Zone', value: formatValue(reserved.availabilityZone) },
        { label: 'Platform', value: formatValue(reserved.platform) },
        { label: 'Tenancy', value: formatStateLabel(reserved.tenancy) },
        { label: 'Start', value: formatDetailDate(reserved.start) },
        { label: 'Expires', value: formatDetailDate(reserved.end) },
        { label: 'Term', value: termLabel(reserved.termSeconds) },
        { label: 'Offering class', value: formatStateLabel(reserved.offeringClass) },
        { label: 'Payment option', value: formatValue(reserved.offeringType) },
        {
          label: 'Upfront price per instance',
          value: formatPrice(reserved.fixedPrice, reserved.currencyCode),
        },
        {
          label: 'Hourly charges per instance',
          value: formatPrice(reserved.hourlyPrice, reserved.currencyCode),
        },
      ]}
    />
  );
}

/** The split panel of the selected purchase. */
export function ReservedInstancesDetails({ reserved }: { reserved: ReservedInstances }) {
  return (
    <Tabs
      ariaLabel="Reserved Instances details"
      tabs={[
        { id: 'details', label: 'Details', content: <DetailsTab reserved={reserved} /> },
        {
          id: 'listings',
          label: 'My Listings',
          content: <MarketplaceListingsTab reservedInstancesId={reserved.reservedInstancesId} />,
        },
        {
          id: 'tags',
          label: 'Tags',
          content: (
            <TagsTable
              tags={Object.fromEntries(reserved.tags.map((tag) => [tag.key, tag.value]))}
            />
          ),
        },
      ]}
    />
  );
}
