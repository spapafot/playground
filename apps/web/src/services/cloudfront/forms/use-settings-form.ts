import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { useEditForm } from '../../../api/use-edit-form';
import { saveFailure } from '../../../api/use-loaded-state';
import { dialogFailure } from '../../../components/dialog-failure';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { type FieldTexts, keepStored } from '../../../utils/edited-form';
import { useCloudFrontChange } from '../cloudfront-queries';

export interface SettingsFormRules<
  State,
  Settings extends object,
  Values extends object,
  Errors extends object,
> {
  /** What was read when the form opened, and the query that it came from. */
  state: State;
  queryKey: QueryKey;
  /** The stored settings. Nothing for a new resource. */
  settingsOf: (state: State) => Settings | undefined;
  /** For stored settings that stand for nothing yet, such as logging that is switched off. */
  isNew?: boolean;
  /** Fills the fields, also those of a new resource. */
  toValues: (settings: Settings | undefined) => Values;
  toSettings: (values: Values, stored: Settings | undefined) => Settings;
  /** What every save sets, although no field shows it. */
  implied?: Partial<Settings>;
  /** `opened` is missing for a new resource, whose defaults have to be valid too. */
  validate: (values: Values, opened: Values | undefined) => Errors;
  /** `loaded` is what the form was opened with, or missing for a new resource. */
  save: (settings: Settings, loaded: Settings | undefined) => Promise<unknown>;
  /** What is read again after a save. */
  changedKeys: readonly QueryKey[];
  /** For the messages, for example "origin". */
  label: string;
  nameOf: (settings: Settings) => string;
  /** The page that opens after the save. */
  backPath: string;
  reapply?: (opened: Values, current: Values, reopened: Values) => Values;
  describe?: (values: Values) => FieldTexts;
}

/**
 * The state of a form that creates or edits a resource, or one part of it such as an origin. An
 * edit sends the stored value of every field that the user left alone, and what the form was
 * opened with, so the API can put only the user's change on top of a fresh read.
 */
export function useSettingsForm<
  State,
  Settings extends object,
  Values extends object,
  Errors extends object,
>(rules: SettingsFormRules<State, Settings, Values, Errors>) {
  const { settingsOf, toValues, toSettings, label, nameOf, backPath } = rules;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isNew = rules.isNew ?? settingsOf(rules.state) === undefined;
  const form = useEditForm(rules.queryKey, rules.state, (state) => toValues(settingsOf(state)), {
    reapply: rules.reapply,
    describe: rules.describe,
  });
  const { state, opened, values, hasChanged, replaced } = form;
  const save = useCloudFrontChange(
    ({ settings, loaded }: { settings: Settings; loaded?: Settings }) =>
      rules.save(settings, loaded),
    rules.changedKeys,
  );
  const errors = rules.validate(values, isNew ? undefined : opened);

  function finish(settings: Settings): void {
    notify({
      type: 'success',
      content: `${label.charAt(0).toUpperCase()}${label.slice(1)} ${nameOf(settings)} was ${isNew ? 'created' : 'updated'}.`,
    });
    navigate(backPath);
  }

  /** The form can't go on from a state without its resource. Then the message of the API stays. */
  function isGone(): boolean {
    const newState = queryClient.getQueryData<State>(rules.queryKey);
    return newState !== undefined && settingsOf(newState) === undefined;
  }

  function reloadAfter(error: ApiError): void {
    if (!isGone()) form.reloadAfter(error);
  }

  function submit(): boolean {
    setHasSubmitted(true);
    if (Object.keys(errors).length > 0) return false;
    const stored = settingsOf(state);
    const settings = toSettings(values, stored);
    if (!stored) {
      save.mutate({ settings }, { onSuccess: () => finish(settings) });
      return true;
    }
    const edited = {
      ...keepStored(stored, toSettings(opened, stored), settings),
      ...rules.implied,
    };
    if (isSameValue(edited, stored)) {
      navigate(backPath);
      return true;
    }
    save.mutate(
      { settings: edited, loaded: stored },
      { onSuccess: () => finish(edited), onError: reloadAfter },
    );
    return true;
  }

  // Also after an earlier change, there is nothing left to save over
  const showsChange = hasChanged && !isGone();
  const failureHeader = `Failed to ${isNew ? 'create' : 'update'} ${label}`;
  return {
    values,
    /** The fields as they are stored. Nothing for a new resource. */
    opened: isNew ? undefined : opened,
    change: form.change,
    /** Empty until the first submit. */
    errors: hasSubmitted ? errors : ({} as Errors),
    isNew,
    pageProps: {
      isSubmitting: save.isPending,
      onSubmit: submit,
      onCancel: () => navigate(backPath),
      // Only where the alert about the change is shown, the error can go without a message
      failure: showsChange
        ? saveFailure(save.error, failureHeader)
        : dialogFailure(save.error, failureHeader),
      changed: showsChange ? { setting: `The ${label}`, replaced } : undefined,
    },
  };
}
