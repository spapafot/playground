import { type FormEvent, useState } from 'react';

import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../components/FormActions';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { errorsOfChanges } from '../../../utils/edited-form';
import { WafQueryState } from '../components/WafQueryState';
import { usePanelNavigation, useUnsavedInput } from '../panels/panel-navigation';
import { PanelBody } from '../panels/PanelBody';
import { wafApi } from '../waf-api';
import { WEB_ACL_LIST_TITLE } from '../waf-labels';
import { wafPaths } from '../waf-paths';
import { useLogging, useWafSave, wafKeys } from '../waf-queries';
import type { LoggingEdit, LoggingState, WafKey } from '../waf-types';
import { DestinationFields } from './DestinationFields';
import { FilterFields } from './FilterFields';
import {
  describeLogging,
  findLoggingErrors,
  hasLoggingErrors,
  type LoggingErrors,
  toLoggingDraft,
  toLoggingEdit,
} from './logging-draft';
import { RedactionFields } from './RedactionFields';

interface LoggingFormProps {
  webAclKey: WafKey;
  openedWith: LoggingState;
}

function LoggingForm({ webAclKey, openedWith }: LoggingFormProps) {
  const { notify } = useNotifications();
  const { open, finish } = usePanelNavigation();
  const save = useWafSave((edit: LoggingEdit) => wafApi.saveLogging(webAclKey, edit));
  const form = useEditForm(wafKeys.logging(webAclKey), openedWith, toLoggingDraft, {
    describe: describeLogging,
  });
  const { state, opened, values, change, reloadAfter } = form;
  const [showErrors, setShowErrors] = useState(false);
  const isChanged = !isSameValue(opened, values);
  useUnsavedInput(isChanged);

  // A stored value that the user left alone is not checked
  const errors: LoggingErrors = errorsOfChanges(
    findLoggingErrors(values),
    values,
    state.logging ? opened : undefined,
  );
  const shownErrors = showErrors ? errors : {};

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowErrors(true);
    if (hasLoggingErrors(errors)) return;
    save.mutate(toLoggingEdit(state, opened, values), {
      onSuccess: () => {
        notify({ type: 'success', content: `The logging of ${webAclKey.name} was saved.` });
        finish();
      },
      onError: (error) => void reloadAfter(error),
    });
  }

  return (
    <form onSubmit={submit}>
      <PanelBody
        error={saveFailure(save.error, 'Failed to save the logging')}
        footer={
          <FormActions
            submitLabel="Save"
            isSubmitting={save.isPending}
            isSubmitDisabled={!isChanged && state.logging !== null}
            onCancel={() => open()}
          />
        }
      >
        <DestinationFields
          type={values.destinationType}
          arn={values.destinationArn}
          errorText={shownErrors.destinationArn}
          onChange={change}
        />
        <RedactionFields
          draft={values}
          headerErrors={shownErrors.redactedHeaders}
          onChange={change}
        />
        <FilterFields draft={values} errors={shownErrors.filters} onChange={change} />
        {form.hasChanged && <ChangedFieldsAlert setting="The logging" replaced={form.replaced} />}
      </PanelBody>
    </form>
  );
}

export function LoggingDestinationPanel({ webAclKey }: { webAclKey: WafKey }) {
  const query = useLogging(webAclKey);
  return (
    <WafQueryState
      query={query}
      data={freshData(query)}
      resourceLabel="logging configuration"
      name={webAclKey.name}
      list={{ href: wafPaths.webAcls, text: WEB_ACL_LIST_TITLE }}
    >
      {(state) => <LoggingForm webAclKey={webAclKey} openedWith={state} />}
    </WafQueryState>
  );
}
