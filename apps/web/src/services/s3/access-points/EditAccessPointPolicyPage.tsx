import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import { useParams } from 'react-router-dom';

import { TAB_PARAM } from '../s3-paths';
import { PolicyForm } from '../shared/PolicyForm';
import { ResourceFormGuard } from '../shared/ResourceFormGuard';
import { accessPointPathsFor } from './access-points-paths';
import { useAccessPoint, usePutAccessPointPolicy } from './access-points-queries';
import type { AccessPointBucketType } from './access-points-types';

interface EditAccessPointPolicyPageProps {
  bucketType?: AccessPointBucketType;
}

export function EditAccessPointPolicyPage({
  bucketType = 'general-purpose',
}: EditAccessPointPolicyPageProps) {
  const { accessPoint: name = '' } = useParams();
  const query = useAccessPoint(name);
  const putPolicy = usePutAccessPointPolicy(name);
  const paths = accessPointPathsFor(bucketType);

  return (
    <ContentLayout header={<Header variant="h1">Edit access point policy</Header>}>
      <ResourceFormGuard
        resourceType="access point"
        resourceName={name}
        query={query}
        listPath={paths.list}
        listText="View all access points"
      >
        {(accessPoint) => (
          <PolicyForm
            title="Access point policy"
            description="In the policy, name objects as <access point ARN>/object/<key>."
            arnLabel="Access Point ARN"
            arn={accessPoint.arn}
            policy={accessPoint.policy}
            mutation={putPolicy}
            returnPath={`${paths.detail(name)}?${TAB_PARAM}=permissions`}
          />
        )}
      </ResourceFormGuard>
    </ContentLayout>
  );
}

export function EditDirectoryAccessPointPolicyPage() {
  return <EditAccessPointPolicyPage bucketType="directory" />;
}
