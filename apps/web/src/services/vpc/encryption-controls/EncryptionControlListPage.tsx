import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { formatValue } from '../../ec2/ec2-format';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { VpcLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { useVpcFilteredQuery } from '../vpc-filter/use-vpc-filter';
import { encryptionControlPaths } from '../vpc-paths';
import { VpcListTabs } from '../vpcs/VpcListTabs';
import { encryptionControlActions } from './encryption-control-actions';
import { ENCRYPTION_CONTROLS_TITLE, formatEncryptionMode } from './encryption-control-display';
import type { EncryptionControlDetail } from './encryption-controls-api';
import { useEncryptionControls } from './encryption-controls-queries';

const COLUMNS: TableProps.ColumnDefinition<EncryptionControlDetail>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (control) => formatValue(control.name),
    sortingField: 'name',
  },
  {
    id: 'id',
    header: 'Encryption control ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: (control) => (
      <RouterLink href={encryptionControlPaths.details(control.encryptionControlId)}>
        {control.encryptionControlId}
      </RouterLink>
    ),
    sortingField: 'encryptionControlId',
    isRowHeader: true,
  },
  {
    id: 'vpcId',
    header: 'VPC ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: (control) => <VpcLink vpcId={control.vpcId} />,
    sortingField: 'vpcId',
  },
  {
    id: 'mode',
    header: 'Mode',
    cell: (control) => formatEncryptionMode(control.mode),
    sortingField: 'mode',
  },
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: (control) => <VpcStateIndicator state={control.state} />,
    sortingField: 'state',
  },
];

const vpcIdsOf = (control: EncryptionControlDetail) => [control.vpcId];

/** The second tab of Your VPCs. */
export function EncryptionControlListPage() {
  const { query, notice } = useVpcFilteredQuery(useEncryptionControls(), vpcIdsOf);
  const navigate = useNavigate();
  return (
    <VpcListTabs activeTab="encryption-controls">
      <VpcResourceList
        title={ENCRYPTION_CONTROLS_TITLE}
        resourceType="encryption control"
        variant="container"
        paths={encryptionControlPaths}
        query={query}
        description={notice}
        columnDefinitions={COLUMNS}
        getId={(control) => control.encryptionControlId}
        getTexts={(control) => [control.name, control.vpcId, control.mode, control.state]}
        actions={encryptionControlActions(navigate)}
      />
    </VpcListTabs>
  );
}
