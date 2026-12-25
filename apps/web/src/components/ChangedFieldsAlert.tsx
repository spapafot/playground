import { ChangedElsewhereAlert } from './ChangedElsewhereAlert';

interface ChangedFieldsAlertProps {
  /** Starts the title, for example "The alarm". */
  setting: string;
}

/** The ChangedElsewhereAlert of a form that uses useEditForm, which saves single fields. */
export function ChangedFieldsAlert({ setting }: ChangedFieldsAlertProps) {
  return (
    <ChangedElsewhereAlert setting={setting}>
      The fields that you left alone now show the new values. The fields that you changed, and those
      that only make sense together with them, stay as you see them. Saving again replaces their new
      values.
    </ChangedElsewhereAlert>
  );
}
