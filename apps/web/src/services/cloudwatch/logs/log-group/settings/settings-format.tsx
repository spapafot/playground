import { EMPTY_VALUE } from '../../../../../config';
import { ActionLink } from '../../../../../components/ActionLink';
import { DeletionProtectionStatus } from '../../DeletionProtectionStatus';

/** On while a data protection policy is in force; a deleted or archived policy is off. */
export function isDataProtectionOn(status: string | null | undefined): boolean {
  return status === 'ACTIVATED';
}

/** On/Off with the console's status icons, or "-" while the settings load. */
export function OnOffStatus({ enabled }: { enabled: boolean | undefined }) {
  return enabled === undefined ? EMPTY_VALUE : <DeletionProtectionStatus enabled={enabled} />;
}

export function formatCount(count: number | null | undefined): string {
  return count === null || count === undefined ? EMPTY_VALUE : String(count);
}

interface ConfigureLinkProps {
  /** What the group has, or nothing; nothing shows "Configure". */
  value: string | undefined;
  label: string;
  onClick: () => void;
}

/** The console's "Configure" link for a setting the group doesn't have yet. */
export function ConfigureLink({ value, label, onClick }: ConfigureLinkProps) {
  return (
    <ActionLink ariaLabel={value ? `View ${label}` : `Configure ${label}`} onClick={onClick}>
      {value ?? 'Configure'}
    </ActionLink>
  );
}
