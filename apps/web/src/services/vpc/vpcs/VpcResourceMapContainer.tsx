import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Toggle from '@cloudscape-design/components/toggle';
import { useMemo, useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ResourceMap } from '../components/resource-map/ResourceMap';
import { modelFromVpcResourceMap } from '../components/resource-map/resource-map-model';
import { useVpcResourceMap } from './vpcs-queries';
import type { VpcSummary } from './vpcs-types';

interface VpcResourceMapContainerProps {
  vpc: Pick<VpcSummary, 'vpcId' | 'name' | 'cidrBlock'>;
  /** The split panel links the VPC node to the details page; the details page does not. */
  vpcHref?: string;
}

/** The "Resource map" tab: H2 with Info, the "Show all details" toggle and the map. */
export function VpcResourceMapContainer({ vpc, vpcHref }: VpcResourceMapContainerProps) {
  const resourceMap = useVpcResourceMap(vpc.vpcId);
  const [showDetails, setShowDetails] = useState(false);
  const model = useMemo(
    () =>
      resourceMap.data ? modelFromVpcResourceMap(vpc, resourceMap.data, vpcHref ?? null) : null,
    [vpc, resourceMap.data, vpcHref],
  );

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Resource map" />}
          actions={
            // The console shows a toggle here
            <Toggle checked={showDetails} onChange={({ detail }) => setShowDetails(detail.checked)}>
              Show all details
            </Toggle>
          }
        >
          Resource map
        </Header>
      }
    >
      {resourceMap.error && (
        <ResourceErrorAlert
          error={resourceMap.error}
          resourceLabel="the resource map"
          onRetry={() => void resourceMap.refetch()}
        />
      )}
      {resourceMap.isPending && <LoadingState text="Loading the resource map" />}
      {model && <ResourceMap model={model} variant="details" showDetails={showDetails} />}
    </Container>
  );
}
