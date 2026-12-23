import { useNotifications, useReportError } from '../../../shell/notifications';
import { useGroupMutation } from './auto-scaling-groups-queries';

interface GroupChange<Input> {
  change: (input: Input) => Promise<unknown>;
  /** A function when the message depends on what was changed. */
  success: string | ((input: Input) => string);
  /** The header of the error message. */
  failure: string;
  onDone: () => void;
}

/** One change of a group with its messages; the dialog that made it closes when it worked. */
export function useGroupChange<Input = void>({
  change,
  success,
  failure,
  onDone,
}: GroupChange<Input>): { isSaving: boolean; save: (input: Input) => void } {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const mutation = useGroupMutation<Input, unknown>(change);
  return {
    isSaving: mutation.isPending,
    save: (input) =>
      mutation.mutate(input, {
        onSuccess: () => {
          notify({
            type: 'success',
            content: typeof success === 'string' ? success : success(input),
          });
          onDone();
        },
        onError: (error) => reportError(error, failure),
      }),
  };
}
