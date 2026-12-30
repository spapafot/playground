import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useRef, type FormEvent, type ReactNode } from 'react';

import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { DialogError } from '../../../components/DialogError';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormActions } from '../../../components/FormActions';
import type { FailureMessage } from '../../../shell/notifications';
import type { ReplacedValue } from '../../../utils/edited-form';

interface FormPageProps {
  title: string;
  description?: string;
  info?: ReactNode;
  submitLabel: string;
  isSubmitting: boolean;
  /** Answers false when a field has an error, which then gets the focus. */
  onSubmit: () => boolean;
  onCancel: () => void;
  failure?: FailureMessage;
  /** After a save that was refused because the setting changed elsewhere. */
  changed?: { setting: string; replaced: readonly ReplacedValue[] };
  children: ReactNode;
}

/** The page of every form of a distribution: heading, containers, messages and buttons. */
export function FormPage({
  title,
  description,
  info,
  submitLabel,
  isSubmitting,
  onSubmit,
  onCancel,
  failure,
  changed,
  children,
}: FormPageProps) {
  const formRef = useRef<HTMLFormElement>(null);

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (!onSubmit() && formRef.current) focusInvalidField(formRef.current);
  }

  return (
    <ContentLayout
      header={
        <Header variant="h1" description={description} info={info}>
          {title}
        </Header>
      }
    >
      <form ref={formRef} onSubmit={submit} noValidate>
        <Form
          actions={
            <FormActions
              submitLabel={submitLabel}
              isSubmitting={isSubmitting}
              onCancel={onCancel}
            />
          }
        >
          <SpaceBetween size="l">
            {children}
            {failure && <DialogError error={failure} />}
            {changed && <ChangedFieldsAlert {...changed} />}
          </SpaceBetween>
        </Form>
      </form>
    </ContentLayout>
  );
}
