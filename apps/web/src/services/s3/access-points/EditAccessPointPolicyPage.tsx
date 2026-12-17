import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import { useParams } from 'react-router-dom';

import { TAB_PARAM } from '../s3-paths';
import { PolicyForm } from '../shared/PolicyForm';
import { ResourceGuard } from '../shared/ResourceGuard';
import { accessPointPaths } from './access-points-paths';
import { useAccessPoint, usePutAccessPointPolicy } from './access-points-queries';

export function EditAccessPointPolicyPage() {
  const { accessPoint: name = '' } = useParams();
  const query = useAccessPoint(name);
  const putPolicy = usePutAccessPointPolicy(name);

  return (
    <ContentLayout header={<Header variant="h1">Edit access point policy</Header>}>
      <ResourceGuard
        resourceType="access point"
        resourceName={name}
        query={query}
        listPath={accessPointPaths.list}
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
            returnPath={`${accessPointPaths.detail(name)}?${TAB_PARAM}=permissions`}
          />
        )}
      </ResourceGuard>
    </ContentLayout>
  );
}
