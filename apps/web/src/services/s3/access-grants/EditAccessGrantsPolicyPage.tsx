import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';

import { PolicyForm } from '../shared/PolicyForm';
import { AccessGrantsInstanceGate } from './AccessGrantsInstanceGate';
import { accessGrantsPaths } from './access-grants-paths';
import { usePutAccessGrantsPolicy } from './access-grants-queries';

export function EditAccessGrantsPolicyPage() {
  const putPolicy = usePutAccessGrantsPolicy();
  return (
    <ContentLayout header={<Header variant="h1">Edit resource policy</Header>}>
      <AccessGrantsInstanceGate action="edit its policy">
        {(instance) => (
          <PolicyForm
            title="Resource policy"
            description="The resource policy, written in JSON, shares the S3 Access Grants instance with other accounts."
            arnLabel="S3 Access Grants instance ARN"
            arn={instance.arn}
            policy={instance.policy}
            mutation={putPolicy}
            returnPath={accessGrantsPaths.tab('permissions')}
          />
        )}
      </AccessGrantsInstanceGate>
    </ContentLayout>
  );
}
