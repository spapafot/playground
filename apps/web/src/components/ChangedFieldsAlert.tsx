import { ChangedElsewhereAlert } from './ChangedElsewhereAlert';

interface ChangedFieldsAlertProps {
  /** Starts the title, for example "The alarm". */
  setting: string;
}

/** The ChangedElsewhereAlert of a form that uses useEditForm, which saves single fields. */
export function ChangedFieldsAlert({ setting }: ChangedFieldsAlertProps) {
  return (
    <ChangedElsewhereAlert setting={setting}>
      The fields that you left alone now show the new values. Saving again replaces the new values
      of the fields that you changed.
    </ChangedElsewhereAlert>
  );
}
