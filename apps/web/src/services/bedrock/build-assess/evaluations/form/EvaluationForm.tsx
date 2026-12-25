import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../../components/FormActions';
import { InfoLink } from '../../../../../components/InfoLink';

interface EvaluationFormProps {
  title: string;
  infoTopic?: string;
  description: string;
  cancelHref: string;
  isSubmitting: boolean;
  errorText?: string;
  onSubmit: () => void;
  children: ReactNode;
}

/** The frame of the three create forms: the title, the containers and "Cancel" and "Create". */
export function EvaluationForm({
  title,
  infoTopic,
  description,
  cancelHref,
  isSubmitting,
  errorText,
  onSubmit,
  children,
}: EvaluationFormProps) {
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
            submitLabel="Create"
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
