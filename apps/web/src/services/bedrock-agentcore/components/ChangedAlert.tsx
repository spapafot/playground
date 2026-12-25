import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';

interface ChangedAlertProps {
  /** Starts the title, for example "The gateway". */
  setting: string;
  /** From useRebasedForm; null shows nothing. */
  replaced: readonly string[] | null;
}

/** Above the buttons of a form whose save was refused: what the next save does. */
export function ChangedAlert({ setting, replaced }: ChangedAlertProps) {
  if (!replaced) return null;
  return (
    <ChangedElsewhereAlert setting={setting}>
      The form now holds your changes on top of the current settings.{' '}
      {replaced.length > 0 &&
        `It now has: ${replaced.join('; ')}. Saving again replaces that with yours. `}
      Check them and save again.
    </ChangedElsewhereAlert>
  );
}
