import Alert from '@cloudscape-design/components/alert';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { PlanDetails } from './PlanDetails';
import { PoolContent } from './PoolContent';

export function FeaturePlanPage() {
  const { poolId = '' } = useParams();
  return (
    <ContentLayout header={<Header variant="h1">Feature plan</Header>}>
      <PoolContent poolId={poolId}>
        {(pool) => (
          <SpaceBetween size="l">
            {pool.tier === 'LITE' && <Alert type="info">This user pool is on the Lite plan.</Alert>}
            <PlanDetails pool={pool} />
          </SpaceBetween>
        )}
      </PoolContent>
    </ContentLayout>
  );
}
