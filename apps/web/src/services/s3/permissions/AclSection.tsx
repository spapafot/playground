import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { AclTable } from '../acl/AclTable';
import { EditSettingButton } from '../components/EditSettingButton';
import { SettingsSection } from '../components/SettingsSection';
import type { AccessControlList, Section } from '../s3-types';
import { ACL_DESCRIPTION } from './permission-descriptions';

const ACL_NAME = 'Access control list (ACL)';

interface AclSectionProps {
  bucketName: string;
  section: Section<AccessControlList>;
  /** S3 refuses ACL changes while the bucket owner enforced setting applies. */
  areAclsEnabled: boolean;
}

export function AclSection({ bucketName, section, areAclsEnabled }: AclSectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={ACL_DESCRIPTION}
          actions={
            <EditSettingButton
              bucketName={bucketName}
              settingId="acl"
              settingName={ACL_NAME}
              disabledReason={
                areAclsEnabled ? undefined : 'ACLs are disabled by the Object Ownership setting.'
              }
            />
          }
        >
          {ACL_NAME}
        </Header>
      }
    >
      <SpaceBetween size="m">
        {!areAclsEnabled && (
          <Alert
            type="info"
            header="This bucket has the bucket owner enforced setting applied for Object Ownership"
          >
            When bucket owner enforced is applied, use bucket policies to control access.
          </Alert>
        )}
        <SettingsSection section={section}>
          {(acl) => <AclTable acl={acl} resourceType="bucket" />}
        </SettingsSection>
      </SpaceBetween>
    </Container>
  );
}
