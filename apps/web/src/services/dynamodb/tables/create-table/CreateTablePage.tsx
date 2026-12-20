import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { ApiError } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { TagsEditor } from '../../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { dynamodbPaths } from '../../dynamodb-paths';
import { useCreateTable } from '../../dynamodb-queries';
import {
  buildCreateTableInput,
  createDefaultValues,
  hasCreateTableErrors,
  NO_CREATE_TABLE_ERRORS,
  validateCreateTable,
  type CreateTableValues,
} from './create-table-model';
import { CustomizedSettingsSections, TableSettingsSection } from './TableSettingsSection';
import { TableDetailsSection } from './TableDetailsSection';

const HTTP_CONFLICT = 409;

export function CreateTablePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createTable = useCreateTable();
  const [values, setValues] = useState(createDefaultValues);
  // Errors stay hidden until the first submit, then follow every edit.
  const [hasSubmitted, setHasSubmitted] = useState(false);
  // The name DynamoDB refused as taken; the error stays on the field until the name changes
  const [takenName, setTakenName] = useState<string | null>(null);
  const validationErrors = hasSubmitted ? validateCreateTable(values) : NO_CREATE_TABLE_ERRORS;
  const errors =
    takenName !== null && takenName === values.name.trim() && !validationErrors.name
      ? {
          ...validationErrors,
          name: `A table named ${takenName} already exists. Enter another name.`,
        }
      : validationErrors;

  function change(changes: Partial<CreateTableValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasCreateTableErrors(validateCreateTable(values))) {
      return;
    }
    const input = buildCreateTableInput(values);
    createTable.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Creating the ${input.name} table. It will be available for use shortly.`,
        });
        navigate(dynamodbPaths.tables);
      },
      onError: (error) => {
        if (error instanceof ApiError && error.status === HTTP_CONFLICT) {
          setTakenName(input.name);
          return;
        }
        reportError(error, `Failed to create the ${input.name} table`);
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create table</Header>}
        actions={
          <FormActions
            submitLabel="Create table"
            isSubmitting={createTable.isPending}
            onCancel={() => navigate(dynamodbPaths.tables)}
          />
        }
      >
        <SpaceBetween size="l">
          <TableDetailsSection values={values} errors={errors} onChange={change} />
          <TableSettingsSection values={values} onChange={change} />
          {values.settingsMode === 'customize' && (
            <CustomizedSettingsSections values={values} errors={errors} onChange={change} />
          )}
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="Tags" />}
                description="Tags are pairs of keys and optional values, that you can assign to AWS resources. You can use tags to control access to your resources or track your AWS spending."
              >
                Tags
              </Header>
            }
          >
            <TagsEditor
              tags={values.tags}
              keyErrors={errors.tagKeys}
              empty="No tags are associated with the resource."
              onChange={(tags) => change({ tags })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
