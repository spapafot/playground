import { type ReactNode, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { useFormFlash } from '../../../shell/use-form-flash';
import { isSameValue } from '../../../utils/changed-fields';
import type { FieldTexts } from '../../../utils/edited-form';
import { kinesisPaths } from '../kinesis-paths';
import { kinesisKeys, useSaveSetting } from '../kinesis-queries';
import type { DataStreamDetails, StreamSettingName, StreamSettings } from '../kinesis-types';
import { EditPageFrame } from './EditPageFrame';

/** One setting of a stream and the fields that show it. */
export interface SettingDefinition<Name extends StreamSettingName, Values extends object> {
  setting: Name;
  /** In lower case for the messages, for example "capacity mode". */
  label: string;
  title: (streamName: string) => string;
  info?: ReactNode;
  read: (stream: DataStreamDetails) => StreamSettings[Name];
  toValues: (stored: StreamSettings[Name]) => Values;
  /** Called only when there is no error. */
  toSetting: (values: Values) => StreamSettings[Name];
  findError?: (values: Values, stream: DataStreamDetails) => string | undefined;
  describe: (values: Values) => FieldTexts;
}

interface SettingFormProps<Name extends StreamSettingName, Values extends object> {
  openedWith: DataStreamDetails;
  definition: SettingDefinition<Name, Values>;
  children: (form: {
    /** The stream that the form was opened with, or the new state after a refused save. */
    stream: DataStreamDetails;
    values: Values;
    change: (changes: Partial<Values>) => void;
    /** Shown from the first try to save on. */
    errorText: string | undefined;
  }) => ReactNode;
}

/** A page that changes one setting. Kinesis takes them one at a time. */
export function SettingForm<Name extends StreamSettingName, Values extends object>({
  openedWith,
  definition,
  children,
}: SettingFormProps<Name, Values>) {
  const { name } = openedWith;
  const { setting, label, read, toValues, toSetting } = definition;
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const { reportFailure, reportSuccess } = useFormFlash(`edit-stream-${setting}`);
  const save = useSaveSetting(name, setting);
  const form = useEditForm(
    kinesisKeys.stream(name),
    openedWith,
    (stream: DataStreamDetails) => toValues(read(stream)),
    {
      describe: definition.describe,
      // The fields are one setting together, so a change of one keeps the others as they are shown
      reapply: (opened, current, reopened) => (isSameValue(opened, current) ? reopened : current),
    },
  );
  const [showErrors, setShowErrors] = useState(false);
  const error = definition.findError?.(form.values, form.state);

  function submit(): void {
    setShowErrors(true);
    if (error) {
      if (formRef.current) focusInvalidField(formRef.current);
      return;
    }
    save.mutate(
      { value: toSetting(form.values), loaded: read(form.state) },
      {
        onSuccess: () => {
          reportSuccess(`The ${label} of ${name} was saved.`);
          navigate(kinesisPaths.stream(name, 'configuration'));
        },
        onError: (saveError) => {
          if (!form.reloadAfter(saveError)) {
            reportFailure(saveError, `Failed to save the ${label} of ${name}`);
          }
        },
      },
    );
  }

  return (
    <EditPageFrame
      streamName={name}
      title={definition.title(name)}
      info={definition.info}
      isSaving={save.isPending || save.isSuccess}
      formRef={formRef}
      onSubmit={submit}
    >
      {children({
        stream: form.state,
        values: form.values,
        change: form.change,
        errorText: showErrors ? error : undefined,
      })}
      {form.hasChanged && <ChangedFieldsAlert setting={`The ${label}`} replaced={form.replaced} />}
    </EditPageFrame>
  );
}
