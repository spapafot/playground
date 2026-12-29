import Button from '@cloudscape-design/components/button';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useCreatePromptVersion } from './prompt-queries';
import type { Prompt } from './prompt-types';

interface CreatePromptVersionButtonProps {
  prompt: Prompt;
  /** Why the draft can't become a version now. */
  disabledReason?: string;
}

/** Takes the snapshot of the saved draft at once, without a dialog, as the console does. */
export function CreatePromptVersionButton({
  prompt,
  disabledReason,
}: CreatePromptVersionButtonProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createVersion = useCreatePromptVersion(prompt.id);

  function create(): void {
    createVersion.mutate(undefined, {
      onSuccess: ({ version }) =>
        notify({ type: 'success', content: `Version ${version} of ${prompt.name} created.` }),
      onError: (error) => reportError(error, 'Failed to create version'),
    });
  }

  return (
    <DoubleClickGuard>
      <Button
        formAction="none"
        disabled={disabledReason !== undefined}
        disabledReason={disabledReason}
        loading={createVersion.isPending}
        onClick={create}
      >
        Create version
      </Button>
    </DoubleClickGuard>
  );
}
