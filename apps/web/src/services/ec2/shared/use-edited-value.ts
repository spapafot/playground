import { useState } from 'react';

interface EditedValue<Value> {
  value: Value;
  setValue: (value: Value) => void;
  /** False while saving would only send the value that the dialog opened with. */
  isChanged: boolean;
}

/**
 * The one setting of a dialog. Saving an unchanged value would take back a change that was made
 * elsewhere while the dialog was open, so the dialogs offer their save button only for a change.
 */
export function useEditedValue<Value>(initial: Value): EditedValue<Value> {
  const [loaded] = useState(() => initial);
  const [value, setValue] = useState(() => initial);
  return { value, setValue: (next) => setValue(() => next), isChanged: value !== loaded };
}
