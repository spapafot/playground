import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import { useParams } from 'react-router-dom';

import { PolicyForm } from '../shared/PolicyForm';
import { ResourceFormGuard } from '../shared/ResourceFormGuard';
import { tableBucketPaths } from './table-buckets-paths';
import {
  usePutTableBucketPolicy,
  usePutTablePolicy,
  useTable,
  useTableBucket,
} from './table-buckets-queries';

export function EditTableBucketPolicyPage() {
  const { bucket: name = '' } = useParams();
  const query = useTableBucket(name);
  const putPolicy = usePutTableBucketPolicy(name);

  return (
    <ContentLayout header={<Header variant="h1">Edit table bucket policy</Header>}>
      <ResourceFormGuard
        resourceType="table bucket"
        resourceName={name}
        query={query}
        listPath={tableBucketPaths.list}
        listText="View all table buckets"
      >
        {(bucket) => (
          <PolicyForm
            title="Table bucket policy"
            description="Add /table/* to the ARN to name the tables of the bucket."
            arnLabel="Table bucket ARN"
            arn={bucket.arn}
            policy={bucket.policy}
            mutation={putPolicy}
            returnPath={tableBucketPaths.bucketTab(name, 'permissions')}
          />
        )}
      </ResourceFormGuard>
    </ContentLayout>
  );
}

export function EditTablePolicyPage() {
  const { bucket: bucketName = '', namespace = '', table: name = '' } = useParams();
  const id = { bucketName, namespace, name };
  const query = useTable(id);
  const putPolicy = usePutTablePolicy(id);

  return (
    <ContentLayout header={<Header variant="h1">Edit table policy</Header>}>
      <ResourceFormGuard
        resourceType="table"
        resourceName={name}
        query={query}
        listPath={tableBucketPaths.bucket(bucketName)}
        listText={`View the tables of ${bucketName}`}
      >
        {(table) => (
          <PolicyForm
            title="Table policy"
            description="The policy applies to this table only."
            arnLabel="Table ARN"
            arn={table.arn}
            policy={table.policy}
            mutation={putPolicy}
            returnPath={tableBucketPaths.tableTab(id, 'permissions')}
          />
        )}
      </ResourceFormGuard>
    </ContentLayout>
  );
}
