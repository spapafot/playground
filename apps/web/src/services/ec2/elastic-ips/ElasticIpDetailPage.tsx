import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsTable } from '../../../components/TagsTable';
import { ManageTagsModal } from '../components/ManageTagsModal';
import { ec2Paths } from '../ec2-paths';
import { elasticIpPaths } from './elastic-ip-paths';
import { useElasticIp } from './elastic-ips-queries';
import { DisassociateElasticIpModal, ReleaseElasticIpsModal } from './ElasticIpModals';
import { ElasticIpSummaryContainer } from './ElasticIpSummaryContainer';
import { dnsAndTransferItems } from './transfer-actions';
import { DisableTransfersModal, EnableTransfersModal } from './TransferModals';
import { UpdateReverseDnsModal } from './UpdateReverseDnsModal';

type DetailModal =
  | 'release'
  | 'disassociate'
  | 'reverse-dns'
  | 'enable-transfers'
  | 'disable-transfers'
  | 'tags'
  | null;

export function ElasticIpDetailPage() {
  const { allocationId = '' } = useParams();
  const navigate = useNavigate();
  const { data: address, error, isPending, refetch } = useElasticIp(allocationId);
  const [modal, setModal] = useState<DetailModal>(null);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Elastic IP address" />}
          actions={
            <ButtonDropdown
              disabled={!address}
              items={[
                { id: 'release', text: 'Release Elastic IP address' },
                { id: 'associate', text: 'Associate Elastic IP address' },
                {
                  id: 'disassociate',
                  text: 'Disassociate Elastic IP address',
                  disabled: !address?.associationId,
                },
                ...dnsAndTransferItems(address ? [address] : []),
                { id: 'tags', text: 'Manage tags' },
              ]}
              onItemClick={({ detail }) => {
                if (detail.id === 'associate') navigate(elasticIpPaths.associate(allocationId));
                else setModal(detail.id as DetailModal);
              }}
            >
              Actions
            </ButtonDropdown>
          }
        >
          {address?.publicIp ?? allocationId}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {isNotFound(error) ? (
          <NotFoundState
            title="Elastic IP address not found"
            message={`The Elastic IP address ${allocationId} does not exist in this Region.`}
            backHref={ec2Paths.elasticIps}
            backText="Back to Elastic IP addresses"
          />
        ) : (
          error && (
            <ResourceErrorAlert
              error={error}
              resourceLabel="Elastic IP address"
              onRetry={() => void refetch()}
            />
          )
        )}
        {isPending && <LoadingState text="Loading Elastic IP address" />}
        {address && <ElasticIpSummaryContainer address={address} />}
        {address && (
          <TagsTable
            tags={Object.fromEntries(address.tags.map((tag) => [tag.key, tag.value]))}
            actions={<Button onClick={() => setModal('tags')}>Manage tags</Button>}
          />
        )}
      </SpaceBetween>
      {modal === 'tags' && address && (
        <ManageTagsModal
          resourceId={address.allocationId}
          tags={address.tags}
          invalidates={['elastic-ips']}
          onDismiss={() => setModal(null)}
        />
      )}
      {modal === 'disassociate' && address && (
        <DisassociateElasticIpModal address={address} onDismiss={() => setModal(null)} />
      )}
      {modal === 'reverse-dns' && address && (
        <UpdateReverseDnsModal address={address} onDismiss={() => setModal(null)} />
      )}
      {modal === 'enable-transfers' && address && (
        <EnableTransfersModal addresses={[address]} onDismiss={() => setModal(null)} />
      )}
      {modal === 'disable-transfers' && address && (
        <DisableTransfersModal addresses={[address]} onDismiss={() => setModal(null)} />
      )}
      {modal === 'release' && address && (
        <ReleaseElasticIpsModal
          addresses={[address]}
          onDismiss={() => setModal(null)}
          onReleased={() => navigate(ec2Paths.elasticIps)}
        />
      )}
    </ContentLayout>
  );
}
