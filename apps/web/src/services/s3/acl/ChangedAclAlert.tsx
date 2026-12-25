import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import type { AccessControlList } from '../s3-types';
import { type AclResourceType, describeGrants } from './acl-grants';

interface ChangedAclAlertProps {
  stored: AccessControlList;
  resourceType: AclResourceType;
}

/**
 * Shown when an access control list changed since its form was opened. S3 replaces the list as a
 * whole, so the stored grants are named for the user to compare.
 */
export function ChangedAclAlert({ stored, resourceType }: ChangedAclAlertProps) {
  const lines = describeGrants(stored.grants, resourceType);
  return (
    <ChangedElsewhereAlert setting="The access control list (ACL)">
      Saving again replaces the whole list with the grants of this form, so a grant that was removed
      elsewhere comes back. {lines.length > 0 ? 'Stored now:' : 'No grants are stored now.'}
      {lines.length > 0 && (
        <ul>
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </ChangedElsewhereAlert>
  );
}
