import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { isChangedSinceOpened } from '../../../api/client';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { cloudFrontKeys } from '../cloudfront-queries';
import type { FunctionDetail } from '../cloudfront-types';
import { useSaveFunctionCode } from './function-queries';

interface EditedCode {
  /** The stored code that the editor showed last, or that the user began to change. */
  base: string;
  /** Null while the editor shows the stored code. */
  typed: string | null;
  /** A save was refused, because the stored code was changed elsewhere. */
  wasRefused: boolean;
}

export interface CodeDraft {
  /** What the editor shows: the typed code, or the stored one while nothing is typed. */
  code: string;
  isUnsaved: boolean;
  isSaving: boolean;
  /** The stored code, when it is another one than the editor showed or the user began to change. */
  newStoredCode: string | null;
  /** Whether a save was refused for that, so that the next one replaces the stored code. */
  wasRefused: boolean;
  change: (code: string) => void;
  save: () => void;
  discard: () => void;
}

/** What the user typed. Code that equals the stored one is no change of it. */
function withTyped({ base, wasRefused }: EditedCode, code: string): EditedCode {
  return code === base
    ? { base, typed: null, wasRefused: false }
    : { base, typed: code, wasRefused };
}

/**
 * The code of the development stage while the user edits it. The page keeps it, not the tab.
 * `isShown` says whether the editor is on the screen.
 */
export function useCodeDraft(
  { name, development }: FunctionDetail,
  { isShown }: { isShown: boolean },
): CodeDraft {
  const queryClient = useQueryClient();
  const queryKey = cloudFrontKeys.function(name);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const saveCode = useSaveFunctionCode(name);
  const [edited, setEdited] = useState<EditedCode>({
    base: development.code,
    typed: null,
    wasRefused: false,
  });
  const { base, typed, wasRefused } = edited;
  const isUnsaved = typed !== null;
  const isOutdated = base !== development.code && !saveCode.isPending;
  if (isShown && !isUnsaved && isOutdated) {
    setEdited({ base: development.code, typed: null, wasRefused: false });
  }

  function keepSaved(code: string): void {
    // When the read after the save failed, the page would show the code from before
    if (queryClient.getQueryState(queryKey)?.status !== 'error') return;
    queryClient.setQueryData<FunctionDetail>(
      queryKey,
      (detail) => detail && { ...detail, development: { ...detail.development, code } },
    );
  }

  function save(): void {
    if (typed === null) return;
    saveCode.mutate(
      { code: typed, loaded: base },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `The code of ${name} was saved.` });
          keepSaved(typed);
          // What was typed while the save ran is a new change
          setEdited((current) =>
            withTyped({ base: typed, typed: null, wasRefused: false }, current.typed ?? typed),
          );
        },
        onError: (error) => {
          const newCode = queryClient.getQueryData<FunctionDetail>(queryKey)?.development.code;
          if (!isChangedSinceOpened(error) || newCode === undefined) {
            reportError(error, 'Failed to save the code');
            setEdited((current) => withTyped(current, current.typed ?? current.base));
            return;
          }
          setEdited((current) =>
            withTyped({ base: newCode, typed: null, wasRefused: true }, current.typed ?? newCode),
          );
        },
      },
    );
  }

  return {
    code: typed ?? development.code,
    isUnsaved,
    isSaving: saveCode.isPending,
    newStoredCode: isOutdated || wasRefused ? development.code : null,
    wasRefused,
    change: (code) =>
      setEdited((current) =>
        // While a save runs, the old code is a change of what is stored after it
        saveCode.isPending ? { ...current, typed: code } : withTyped(current, code),
      ),
    save,
    discard: () => setEdited({ base: development.code, typed: null, wasRefused: false }),
  };
}
