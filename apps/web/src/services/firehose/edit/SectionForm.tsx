import { type ReactNode, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { useFormFlash } from '../../../shell/use-form-flash';
import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import { hasErrors } from '../fields/destination-values';
import { firehosePaths } from '../firehose-paths';
import { firehoseKeys, useSaveSection } from '../firehose-queries';
import type { FirehoseStreamDetails, StreamSectionName, StreamSections } from '../firehose-types';
import { EditPageFrame } from './EditPageFrame';

/** One section of the settings and the fields that show it. */
export interface SectionDefinition<
  Name extends StreamSectionName,
  Values extends object,
  Errors extends object,
> {
  section: Name;
  /** In lower case for the messages, for example "destination settings". */
  label: string;
  /** "was" or "were", to go with the label. */
  verb: 'was' | 'were';
  title: string;
  read: (stream: FirehoseStreamDetails) => StreamSections[Name];
  toValues: (stream: FirehoseStreamDetails) => Values;
  /** Called only when there is no error. */
  toSection: (
    stream: FirehoseStreamDetails,
    opened: Values,
    values: Values,
  ) => StreamSections[Name];
  findErrors: (values: Values, opened: Values, stream: FirehoseStreamDetails) => Errors;
  describe: (values: Values) => FieldTexts;
  /** Fields that make sense only together: a change of one keeps the others as they are shown. */
  groups?: readonly (readonly (keyof Values)[])[];
}

interface SectionFormProps<
  Name extends StreamSectionName,
  Values extends object,
  Errors extends object,
> {
  openedWith: FirehoseStreamDetails;
  definition: SectionDefinition<Name, Values, Errors>;
  children: (form: {
    values: Values;
    /** What is stored, or the new state after a refused save. */
    opened: Values;
    change: (changes: Partial<Values>) => void;
    /** Undefined until the first try to save. */
    errors: Errors | undefined;
  }) => ReactNode;
}

/** A page that changes one section of the settings. */
export function SectionForm<
  Name extends StreamSectionName,
  Values extends object,
  Errors extends object,
>({ openedWith, definition, children }: SectionFormProps<Name, Values, Errors>) {
  const { name } = openedWith;
  const { section, label, verb, read, toSection, groups } = definition;
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const { reportFailure, reportSuccess } = useFormFlash(`edit-firehose-${section}`);
  const save = useSaveSection(name, section);
  const form = useEditForm(firehoseKeys.stream(name), openedWith, definition.toValues, {
    describe: definition.describe,
    reapply: (opened, current, reopened) => reapplyFields(opened, current, reopened, groups),
  });
  const [showErrors, setShowErrors] = useState(false);
  const errors = definition.findErrors(form.values, form.opened, form.state);

  function submit(): void {
    setShowErrors(true);
    if (hasErrors(errors)) {
      if (formRef.current) focusInvalidField(formRef.current);
      return;
    }
    save.mutate(
      { value: toSection(form.state, form.opened, form.values), loaded: read(form.state) },
      {
        onSuccess: () => {
          reportSuccess(`The ${label} of ${name} ${verb} saved.`);
          navigate(firehosePaths.stream(name, 'configuration'));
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
      title={definition.title}
      isSaving={save.isPending || save.isSuccess}
      formRef={formRef}
      onSubmit={submit}
    >
      {children({
        values: form.values,
        opened: form.opened,
        change: form.change,
        errors: showErrors ? errors : undefined,
      })}
      {form.hasChanged && <ChangedFieldsAlert setting={`The ${label}`} replaced={form.replaced} />}
    </EditPageFrame>
  );
}
