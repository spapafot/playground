import Box from '@cloudscape-design/components/box';

import type { PredefinedGrantee } from './acl-grants';

interface GranteeCellProps {
  grantee: PredefinedGrantee;
  ownerId: string | null;
}

/** A predefined grantee with the canonical ID or group URI S3 stores for it. */
export function GranteeCell({ grantee, ownerId }: GranteeCellProps) {
  return (
    <>
      <div>{grantee.name}</div>
      {(grantee.groupUri || ownerId) && (
        <Box variant="small">
          {grantee.groupUri ? `Group: ${grantee.groupUri}` : `Canonical ID: ${ownerId}`}
        </Box>
      )}
    </>
  );
}
