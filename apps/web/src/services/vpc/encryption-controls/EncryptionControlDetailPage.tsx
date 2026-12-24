import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { TagsTable } from '../../../components/TagsTable';
import { formatValue } from '../../ec2/ec2-format';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { CopyableVpcLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { encryptionControlPaths } from '../vpc-paths';
import { BlockingResourcesTable } from './BlockingResourcesTable';
import { encryptionControlActions } from './encryption-control-actions';
import {
  ENCRYPTION_CONTROLS_TITLE,
  EXCLUSION_LABELS,
  formatEncryptionMode,
} from './encryption-control-display';
import type { EncryptionControlExclusion } from './encryption-controls-api';
import { useEncryptionControl } from './encryption-controls-queries';

const ID_LABEL = 'Encryption control ID';

function ExclusionsTable({ exclusions }: { exclusions: readonly EncryptionControlExclusion[] }) {
  return (
    <Table
      items={exclusions}
      trackBy="type"
      header={
        <Header description="Enforce mode lets the traffic of enabled exclusions through unencrypted.">
          Exclusions
        </Header>
      }
      columnDefinitions={[
        {
          id: 'type',
          header: 'Traffic',
          cell: (exclusion) => EXCLUSION_LABELS[exclusion.type],
          isRowHeader: true,
        },
        {
          id: 'state',
          header: 'Exclusion',
          cell: (exclusion) => <VpcStateIndicator state={exclusion.state} />,
        },
      ]}
    />
  );
}

export function EncryptionControlDetailPage() {
  const { encryptionControlId = '' } = useParams();
  const navigate = useNavigate();
  const control = useEncryptionControl(encryptionControlId);
  const actions = encryptionControlActions(navigate, () => navigate(encryptionControlPaths.list));
  return (
    <ResourceDetailLayout
      id={encryptionControlId}
      resourceType="encryption control"
      query={control}
      listHref={encryptionControlPaths.list}
      listTitle={ENCRYPTION_CONTROLS_TITLE}
      actions={<ResourceActions resource={control.data} actions={actions} />}
    >
      {({ encryptionControlId: id, vpcId, mode, state, stateMessage, exclusions, tags }) => (
        <SpaceBetween size="l">
          <DetailsContainer
            items={[
              { label: ID_LABEL, value: <CopyableValue label={ID_LABEL} value={id} /> },
              { label: 'Mode', value: formatEncryptionMode(mode) },
              { label: 'State', value: <VpcStateIndicator state={state} /> },
              { label: 'VPC ID', value: <CopyableVpcLink vpcId={vpcId} /> },
              { label: 'State message', value: formatValue(stateMessage) },
            ]}
          />
          <DetailTabs
            ariaLabel="Encryption control details tabs"
            tabs={[
              {
                id: 'exclusions',
                label: 'Exclusions',
                content: <ExclusionsTable exclusions={exclusions} />,
              },
              {
                id: 'blocking-resources',
                label: 'Blocking resources',
                content: <BlockingResourcesTable encryptionControlId={id} />,
              },
              {
                id: 'tags',
                label: 'Tags',
                content: (
                  <TagsTable tags={Object.fromEntries(tags.map((tag) => [tag.key, tag.value]))} />
                ),
              },
            ]}
          />
        </SpaceBetween>
      )}
    </ResourceDetailLayout>
  );
}
