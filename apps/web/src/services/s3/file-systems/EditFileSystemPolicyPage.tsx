import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import { useParams } from 'react-router-dom';

import { PolicyForm } from '../shared/PolicyForm';
import { ResourceFormGuard } from '../shared/ResourceFormGuard';
import { fileSystemPaths } from './file-systems-paths';
import { useFileSystem, usePutFileSystemPolicy } from './file-systems-queries';

export function EditFileSystemPolicyPage() {
  const { fileSystem: id = '' } = useParams();
  const query = useFileSystem(id);
  const putPolicy = usePutFileSystemPolicy(id);

  return (
    <ContentLayout header={<Header variant="h1">Edit file system policy</Header>}>
      <ResourceFormGuard
        resourceType="file system"
        resourceName={id}
        query={query}
        listPath={fileSystemPaths.list}
        listText="View all file systems"
      >
        {(fileSystem) => (
          <PolicyForm
            title="File system policy"
            description="The file system policy, written in JSON, controls which clients can mount, read and write the file system."
            arnLabel="File system ARN"
            arn={fileSystem.arn}
            policy={fileSystem.policy}
            mutation={putPolicy}
            returnPath={fileSystemPaths.tab(id, 'permissions')}
          />
        )}
      </ResourceFormGuard>
    </ContentLayout>
  );
}
