import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import type { FormEvent, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { dynamodbPaths, type TableTabId } from '../../dynamodb-paths';

interface TableSettingsFormProps {
  tableName: string;
  title: string;
  description?: string;
  isSubmitting: boolean;
  /** Validates and saves; the page stays open until the save succeeds. */
  onSubmit: () => void;
  submitLabel?: string;
  /** The tab Cancel goes back to. */
  returnTab?: TableTabId;
  children: ReactNode;
}

/** The full-page form of one table setting, with Cancel back to the table and Save changes. */
export function TableSettingsForm({
  tableName,
  title,
  description,
  isSubmitting,
  onSubmit,
  submitLabel = 'Save changes',
  returnTab,
  children,
}: TableSettingsFormProps) {
  const navigate = useNavigate();

  function submit(event: FormEvent): void {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={description}>
            {title}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={submitLabel}
            isSubmitting={isSubmitting}
            onCancel={() => navigate(dynamodbPaths.table(tableName, returnTab))}
          />
        }
      >
        {children}
      </Form>
    </form>
  );
}
