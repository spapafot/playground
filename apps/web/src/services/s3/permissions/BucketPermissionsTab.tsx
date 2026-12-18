import SpaceBetween from '@cloudscape-design/components/space-between';

import type { Bucket } from '../../../api/types';
import { EditSettingButton } from '../components/EditSettingButton';
import { QueryGate } from '../components/QueryGate';
import { useBucketPermissions } from '../s3-queries';
import type { BucketPermissions } from '../s3-types';
import { AccessOverviewSection } from './AccessOverviewSection';
import { AclSection } from './AclSection';
import { DeletePolicyButton } from './DeletePolicyButton';
import { JsonDocumentSection } from './JsonDocumentSection';
import { areAclsEnabled } from './object-ownership';
import { ObjectOwnershipSection } from './ObjectOwnershipSection';
import { CORS_DESCRIPTION, POLICY_DESCRIPTION } from './permission-descriptions';
import { PublicAccessSection } from './PublicAccessSection';

const CORS_NAME = 'Cross-origin resource sharing (CORS)';
const POLICY_NAME = 'Bucket policy';

interface PermissionSectionsProps {
  bucketName: string;
  permissions: BucketPermissions;
}

function PermissionSections({ bucketName, permissions }: PermissionSectionsProps) {
  const { access, publicAccessBlock, policy, ownership, acl, cors } = permissions;
  return (
    <SpaceBetween size="l">
      <AccessOverviewSection bucketName={bucketName} access={access} />
      <PublicAccessSection bucketName={bucketName} section={publicAccessBlock} />
      <JsonDocumentSection
        title={POLICY_NAME}
        description={POLICY_DESCRIPTION}
        placeholder="No policy to display."
        section={policy}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <EditSettingButton
              bucketName={bucketName}
              settingId="policy"
              settingName={POLICY_NAME}
            />
            <DeletePolicyButton
              bucketName={bucketName}
              hasPolicy={policy.status === 'ok' && policy.value !== null}
            />
          </SpaceBetween>
        }
      />
      <ObjectOwnershipSection bucketName={bucketName} section={ownership} />
      <AclSection
        bucketName={bucketName}
        section={acl}
        areAclsEnabled={ownership.status === 'ok' && areAclsEnabled(ownership.value)}
      />
      <JsonDocumentSection
        title={CORS_NAME}
        description={CORS_DESCRIPTION}
        placeholder="No configurations to display"
        section={cors}
        actions={
          <EditSettingButton bucketName={bucketName} settingId="cors" settingName={CORS_NAME} />
        }
      />
    </SpaceBetween>
  );
}

export function BucketPermissionsTab({ bucket }: { bucket: Bucket }) {
  return (
    <QueryGate query={useBucketPermissions(bucket.name)} resourceLabel="bucket permissions">
      {(permissions) => <PermissionSections bucketName={bucket.name} permissions={permissions} />}
    </QueryGate>
  );
}
