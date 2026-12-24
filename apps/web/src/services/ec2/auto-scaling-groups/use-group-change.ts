import type { ApiError } from '../../../api/client';
import { dialogFailure } from '../../../components/dialog-failure';
import {
  useNotifications,
  useReportError,
  type FailureMessage,
} from '../../../shell/notifications';
import { useGroupMutation } from './auto-scaling-groups-queries';

interface GroupChange<Input> {
  change: (input: Input) => Promise<unknown>;
  /** A function when the message depends on what was changed. */
  success: string | ((input: Input) => string);
  /** The header of the error message. */
  failure: string;
  onDone: () => void;
}

interface GroupChangeState<Input> {
  isSaving: boolean;
  save: (input: Input) => void;
}

function useSaveChange<Input>(
  { change, success, onDone }: GroupChange<Input>,
  onError?: (error: ApiError) => void,
) {
  const { notify } = useNotifications();
  const mutation = useGroupMutation<Input, void>(async (input) => {
    await change(input);
    const content = typeof success === 'string' ? success : success(input);
    // Not in an onSuccess of mutate: that one is lost when the refresh takes the form away. The
    // text is the id, so the same change made twice does not stack two equal messages
    notify({ id: content, type: 'success', content });
  });
  const save = (input: Input) => mutation.mutate(input, { onSuccess: onDone, onError });
  return { isSaving: mutation.isPending, save, error: mutation.error };
}

/** One change of a group made on a page, with its messages above the page. */
export function useGroupChange<Input = void>(change: GroupChange<Input>): GroupChangeState<Input> {
  const reportError = useReportError();
  const { isSaving, save } = useSaveChange(change, (error) => reportError(error, change.failure));
  return { isSaving, save };
}

/**
 * One change of a group made in a dialog, which closes when it worked. Show the error inside the
 * dialog: it covers the messages of the page.
 */
export function useGroupDialogChange<Input = void>(
  change: GroupChange<Input>,
): GroupChangeState<Input> & { error: FailureMessage | undefined } {
  const { isSaving, save, error } = useSaveChange(change);
  return { isSaving, save, error: dialogFailure(error, change.failure) };
}
