import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import type { StackOptionsForm } from './use-stack-options-form';

/** Tells that the stack was changed elsewhere, once a request was refused for that. */
export function StackChangedAlert({ form }: { form: StackOptionsForm }) {
  if (!form.hasChanged) return null;
  return (
    <ChangedFieldsAlert
      setting={`The stack ${form.state.name}`}
      replaced={form.replaced}
      notes={[
        'Go through the steps again: the template and the parameters of the stack can be other ones now.',
      ]}
    />
  );
}
