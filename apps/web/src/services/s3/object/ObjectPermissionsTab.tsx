import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { AclTable } from '../acl/AclTable';
import { QueryGate } from '../components/QueryGate';
import { areAclsEnabled } from '../permissions/object-ownership';
import { OBJECT_ACL_DESCRIPTION } from '../permissions/permission-descriptions';
import { s3Paths } from '../s3-paths';
import { useBucketPermissions } from '../s3-queries';
import type { ObjectRef } from '../s3-types';
import { useObjectAcl } from './use-object-acl';

const ACLS_DISABLED_REASON = 'ACLs are disabled by the Object Ownership setting of the bucket.';

interface ObjectPermissionsTabProps {
  bucketName: string;
  objectRef: ObjectRef;
}

export function ObjectPermissionsTab({ bucketName, objectRef }: ObjectPermissionsTabProps) {
  const navigate = useNavigate();
  const acl = useObjectAcl(bucketName, objectRef);
  return (
    <QueryGate query={useBucketPermissions(bucketName)} resourceLabel="bucket permissions">
      {({ ownership }) => {
        const isDisabled = ownership.status === 'ok' && !areAclsEnabled(ownership.value);
        return (
          <Container
            header={
              <Header
                variant="h2"
                description={OBJECT_ACL_DESCRIPTION}
                actions={
                  <Button
                    ariaLabel="Edit access control list (ACL)"
                    disabled={isDisabled}
                    disabledReason={isDisabled ? ACLS_DISABLED_REASON : undefined}
                    onClick={() => navigate(s3Paths.objectSetting(bucketName, 'acl', objectRef))}
                  >
                    Edit
                  </Button>
                }
              >
                Access control list (ACL)
              </Header>
            }
          >
            <SpaceBetween size="m">
              {isDisabled && (
                <Alert
                  type="info"
                  header={
                    'This bucket has the bucket owner enforced setting applied for Object ' +
                    'Ownership'
                  }
                >
                  When bucket owner enforced is applied, use bucket policies to control access.
                </Alert>
              )}
              <QueryGate query={acl} resourceLabel="access control list">
                {(current) => <AclTable acl={current} resourceType="object" />}
              </QueryGate>
            </SpaceBetween>
          </Container>
        );
      }}
    </QueryGate>
  );
}
