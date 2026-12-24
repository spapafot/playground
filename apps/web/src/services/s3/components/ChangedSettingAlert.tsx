import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';

interface ChangedSettingAlertProps {
  /** Starts the title, for example "The lifecycle rule". */
  setting: string;
  /** Whether the setting was deleted, so that the next save stores it again. */
  isDeleted?: boolean;
}

/** Says that a save was refused because the setting was changed elsewhere, and what comes next. */
export function ChangedSettingAlert({ setting, isDeleted = false }: ChangedSettingAlertProps) {
  return (
    <ChangedElsewhereAlert setting={setting}>
      {isDeleted
        ? 'It was deleted. Saving again stores yours.'
        : 'Saving again replaces what is stored now with your settings.'}
    </ChangedElsewhereAlert>
  );
}
