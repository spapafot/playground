import { RolePermissionsFields } from '../../components/RolePermissionsFields';
import type { ServiceRoleChoice } from '../../components/service-role';
import { CollapsibleSection } from '../../components/CollapsibleSection';

interface PermissionsSectionProps {
  role: ServiceRoleChoice;
  defaultRoleName: string;
  errorText: string | null | undefined;
  onChange: (role: ServiceRoleChoice) => void;
}

/** "Permissions": a new role with the console's name, or one of the account. */
export function PermissionsSection(props: PermissionsSectionProps) {
  return (
    <CollapsibleSection
      header="Permissions"
      description="Configure IAM permissions for resource access and encryption."
      hasError={Boolean(props.errorText)}
    >
      <RolePermissionsFields {...props} />
    </CollapsibleSection>
  );
}
