import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { isChangedSinceOpened } from '../../../api/client';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { cloudFrontKeys } from '../cloudfront-queries';
import type { FunctionDetail } from '../cloudfront-types';
import { useSaveFunctionCode } from './function-queries';

interface Draft {
  code: string;
  /** What was stored when the user began to type, or after a refused save. */
  loaded: string;
  /** A save was refused, because the stored code was changed elsewhere. */
  hasChanged: boolean;
}

export interface CodeDraft {
  /** What the editor shows: the typed code, or the stored one while nothing is typed. */
  code: string;
  isUnsaved: boolean;
  isSaving: boolean;
  /** The code that the next save replaces, after a change made elsewhere. */
  replacedCode: string | null;
  change: (code: string) => void;
  save: () => void;
  discard: () => void;
}

/** The code of the development stage while the user edits it. The page keeps it, not the tab. */
export function useCodeDraft({ name, development }: FunctionDetail): CodeDraft {
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const saveCode = useSaveFunctionCode(name);
  const [draft, setDraft] = useState<Draft | null>(null);
  const isUnsaved = draft !== null && draft.code !== draft.loaded;

  function storedCode(): string | undefined {
    return queryClient.getQueryData<FunctionDetail>(cloudFrontKeys.function(name))?.development
      .code;
  }

  function save(): void {
    if (!draft) return;
    const { code, loaded } = draft;
    saveCode.mutate(
      { code, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `The code of ${name} was saved.` });
          // What was typed while the save ran is a new change
          setDraft((current) =>
            current === null || (current.code === code && storedCode() === code)
              ? null
              : { code: current.code, loaded: code, hasChanged: false },
          );
        },
        onError: (error) => {
          const newCode = storedCode();
          if (!isChangedSinceOpened(error) || newCode === undefined) {
            reportError(error, 'Failed to save the code');
            return;
          }
          setDraft((current) => current && { ...current, loaded: newCode, hasChanged: true });
        },
      },
    );
  }

  return {
    code: draft?.code ?? development.code,
    isUnsaved,
    isSaving: saveCode.isPending,
    replacedCode: draft?.hasChanged && isUnsaved ? draft.loaded : null,
    change: (code) =>
      setDraft((current) => ({
        loaded: current?.loaded ?? development.code,
        hasChanged: current?.hasChanged ?? false,
        code,
      })),
    save,
    discard: () => setDraft(null),
  };
}
