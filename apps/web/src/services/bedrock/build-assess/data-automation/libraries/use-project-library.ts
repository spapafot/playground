import { useState } from 'react';

import { isChangedSinceOpened } from '../../../../../api/client';
import { dialogFailure } from '../../../../../components/dialog-failure';
import { type FailureMessage, useNotifications } from '../../../../../shell/notifications';
import { useClickPause } from '../../../components/use-click-pause';
import { arnLastSegment } from '../../build-assess-format';
import { useProject } from '../../build-assess-queries';
import { useLibraries, useSetProjectLibrary } from './library-queries';

export interface LibraryName {
  arn: string;
  name: string;
}

interface ProjectLibraryOptions {
  projectArn: string;
  /** The library that the page showed when the dialog opened, null for none. */
  openedWith: LibraryName | null;
  /** Heads the message of a failed save. */
  failureHeader: string;
  /** After a save, or when a change made elsewhere has done the same already. */
  onDone: () => void;
}

interface ProjectLibraryEdit {
  /** The library that the next save replaces. */
  stored: LibraryName | null;
  /** The library was changed elsewhere, and `stored` is the new one: the dialog has to say so. */
  hasChanged: boolean;
  isSaving: boolean;
  /** Another library has just taken the place of `stored`, which the next click would replace. */
  isClickPaused: boolean;
  failure: FailureMessage | undefined;
  save: (library: LibraryName | null, successText: string) => void;
}

/** Gives a project another library, or none, from a dialog. */
export function useProjectLibrary({
  projectArn,
  openedWith,
  failureHeader,
  onDone,
}: ProjectLibraryOptions): ProjectLibraryEdit {
  const { notify } = useNotifications();
  const { data: project } = useProject(projectArn);
  const { data: libraries } = useLibraries();
  const setProjectLibrary = useSetProjectLibrary();
  const [isRefused, setIsRefused] = useState(false);
  // Without the project there is no new state to show, so the refusal itself is shown
  const hasChanged = isRefused && project !== undefined;
  const stored = hasChanged ? nameLibrary(project.libraryArn) : openedWith;

  const isClickPaused = useClickPause(stored?.arn);

  function nameLibrary(arn: string | null): LibraryName | null {
    if (!arn) return null;
    const library = libraries?.find((candidate) => candidate.arn === arn);
    return { arn, name: library?.name ?? arnLastSegment(arn) };
  }

  function save(library: LibraryName | null, successText: string): void {
    if (hasChanged && library?.arn === stored?.arn) {
      onDone();
      return;
    }
    setProjectLibrary.mutate(
      { projectArn, libraryArn: library?.arn ?? null, loaded: stored?.arn ?? null },
      {
        onSuccess: () => {
          notify({ type: 'success', content: successText });
          onDone();
        },
        onError: (error) => setIsRefused(isRefused || isChangedSinceOpened(error)),
      },
    );
  }

  const { error, isPending } = setProjectLibrary;
  return {
    stored,
    hasChanged,
    isSaving: isPending,
    isClickPaused,
    failure:
      hasChanged && isChangedSinceOpened(error) ? undefined : dialogFailure(error, failureHeader),
    save,
  };
}
