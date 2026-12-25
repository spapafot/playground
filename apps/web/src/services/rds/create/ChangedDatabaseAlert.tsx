import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';

interface ChangedDatabaseAlertProps {
  noun: 'DB instance' | 'DB cluster';
  /** The typed password was dropped, because Secrets Manager manages it now. */
  hasLostPassword: boolean;
}

/** After a refused save of Modify. The summary then compares the form with the new state. */
export function ChangedDatabaseAlert({ noun, hasLostPassword }: ChangedDatabaseAlertProps) {
  return (
    <ChangedElsewhereAlert setting={`The ${noun}`}>
      {hasLostPassword &&
        'Only the password is left out, because AWS Secrets Manager manages the master password now. '}
      The settings that you left alone now show the new values. The summary of modifications lists
      every value that saving again replaces.
    </ChangedElsewhereAlert>
  );
}
