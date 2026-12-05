import { cognitoPaths } from '../cognito-paths';

/** The console's edit links have this shape (.../user-pool-security/edit/encryption-at-rest). */
const EDIT_DELETION_PROTECTION = 'edit/deletion-protection';

export const poolsPaths = {
  editDeletionProtectionPattern: `${cognitoPaths.sectionPattern('userPoolSecurity')}/${EDIT_DELETION_PROTECTION}`,
  editDeletionProtection: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'userPoolSecurity')}/${EDIT_DELETION_PROTECTION}`,
};
