import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';

interface JobFormProps {
  title: string;
  infoTopic?: string;
  description: string;
  submitLabel: string;
  cancelHref: string;
  isSubmitting: boolean;
  errorText?: string;
  onSubmit: () => void;
  children: ReactNode;
}

/** The frame of a form that creates a job: the title, the containers and the footer buttons. */
export function JobForm({
  title,
  infoTopic,
  description,
  submitLabel,
  cancelHref,
  isSubmitting,
  errorText,
  onSubmit,
  children,
}: JobFormProps) {
  const navigate = useNavigate();
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <Form
        header={
          <Header
            variant="h1"
            info={infoTopic && <InfoLink topic={infoTopic} />}
            description={description}
          >
            {title}
          </Header>
        }
        errorText={errorText}
        actions={
          <FormActions
            submitLabel={submitLabel}
            isSubmitting={isSubmitting}
            onCancel={() => navigate(cancelHref)}
          />
        }
      >
        <SpaceBetween size="l">{children}</SpaceBetween>
      </Form>
    </form>
  );
}
