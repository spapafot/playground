import FormField from '@cloudscape-design/components/form-field';
import Textarea from '@cloudscape-design/components/textarea';
import { useRef, useState } from 'react';

import type { ApiError } from '../../../api/client';
import { fieldErrorOf } from '../../../api/field-error';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import {
  describeFailure,
  type FailureMessage,
  useNotifications,
} from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';

const HTTP_BAD_REQUEST = 400;
const TEXTAREA_ROWS = 8;

interface UploadTextModalProps<Created> {
  title: string;
  label: string;
  description: string;
  confirmLabel: string;
  emptyMessage: string;
  isUploading: boolean;
  upload: (
    text: string,
    callbacks: { onSuccess: (created: Created) => void; onError: (error: ApiError) => void },
  ) => void;
  successMessage: (created: Created) => string;
  failureMessage: string;
  /** What is wrong with the text before it is sent, if anything. */
  validate: (text: string) => string | undefined;
  onDismiss: () => void;
}

/** Upload SSH public key and Upload X.509 certificate: one text area that IAM checks. */
export function UploadTextModal<Created>({
  title,
  label,
  description,
  confirmLabel,
  emptyMessage,
  isUploading,
  upload,
  successMessage,
  failureMessage,
  validate,
  onDismiss,
}: UploadTextModalProps<Created>) {
  const { notify } = useNotifications();
  const field = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [rejection, setRejection] = useState<{ text: string; message: string } | null>(null);
  const [failure, setFailure] = useState<FailureMessage>();
  const formatError = text.trim() ? validate(text) : emptyMessage;
  const errorText =
    rejection?.text === text ? rejection.message : isSubmitted ? formatError : undefined;

  function submit(): void {
    setIsSubmitted(true);
    if (formatError !== undefined) return;
    setFailure(undefined);
    upload(text.trim(), {
      onSuccess: (created) => {
        notify({ type: 'success', content: successMessage(created) });
        onDismiss();
      },
      onError: (error) => {
        if (error.status === HTTP_BAD_REQUEST) {
          setRejection({ text, message: fieldErrorOf(error, 'body') ?? error.message });
          if (field.current) focusInvalidField(field.current);
          return;
        }
        setFailure(describeFailure(error, failureMessage));
      },
    });
  }

  return (
    <ConfirmModal
      title={title}
      confirmLabel={confirmLabel}
      loading={isUploading}
      error={failure}
      onConfirm={submit}
      onDismiss={onDismiss}
    >
      <div ref={field}>
        <FormField label={label} description={description} errorText={errorText}>
          <Textarea
            value={text}
            rows={TEXTAREA_ROWS}
            ariaLabel={label}
            onChange={({ detail }) => setText(detail.value)}
          />
        </FormField>
      </div>
    </ConfirmModal>
  );
}
