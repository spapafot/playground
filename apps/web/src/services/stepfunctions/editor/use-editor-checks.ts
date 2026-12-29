import { useState } from 'react';

import { errorsOfChanges } from '../../../utils/edited-form';
import {
  type EditorErrors,
  editorErrors,
  type EditorValues,
  hasConfigErrors,
} from './editor-values';
import type { EditorView } from './StateMachineEditor';
import { type DefinitionCheck, useDefinitionCheck } from './use-definition-check';

interface EditorChecks {
  view: EditorView;
  setView: (view: EditorView) => void;
  check: DefinitionCheck;
  /** Nothing until the first try to save. */
  errors: EditorErrors | undefined;
  /** Answers whether the form can be saved, and shows the view with the problem when it can't. */
  submit: () => boolean;
  /** After a save: shows no errors again until the next one. */
  restart: () => void;
}

/** The fields that an error is about when it is not the field of the same name alone. */
const ERROR_SOURCES: Partial<Record<keyof EditorErrors, readonly (keyof EditorValues)[]>> = {
  roleArn: ['role'],
  logGroupName: ['logLevel', 'logGroupName'],
  kmsKeyId: ['usesCustomerKey', 'kmsKeyId'],
};

/**
 * What keeps a form from being saved: the findings about the definition, and wrong fields.
 * `opened` is what an edited state machine has. Its own values never keep a change from being
 * saved.
 */
export function useEditorChecks(values: EditorValues, opened?: EditorValues): EditorChecks {
  const [view, setView] = useState<EditorView>('code');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const check = useDefinitionCheck(values.definition, values.type);
  const errors = errorsOfChanges(editorErrors(values), values, opened, ERROR_SOURCES);
  const hasDefinitionProblem =
    values.definition !== opened?.definition &&
    check.isCurrent &&
    check.validation?.isValid === false;

  function submit(): boolean {
    setHasSubmitted(true);
    if (hasDefinitionProblem || errors.definition) {
      setView('code');
      return false;
    }
    if (hasConfigErrors(errors)) {
      setView('config');
      return false;
    }
    return true;
  }

  return {
    view,
    setView,
    check,
    errors: hasSubmitted ? errors : undefined,
    submit,
    restart: () => setHasSubmitted(false),
  };
}
