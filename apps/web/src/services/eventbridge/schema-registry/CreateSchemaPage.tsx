import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { eventbridgePaths, REGISTRY_QUERY_PARAMETER } from '../eventbridge-paths';
import { SCHEMA_TEMPLATES } from './schema-format';
import { buildCreateSchemaInput, type SchemaFormValues } from './schema-form-model';
import { SchemaForm } from './SchemaForm';
import { useCreateSchema } from './schemas-queries';

const DEFAULT_TYPE = 'OpenApi3';

export function CreateSchemaPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [values, setValues] = useState<SchemaFormValues>(() => ({
    name: '',
    registryName: searchParams.get(REGISTRY_QUERY_PARAMETER) ?? '',
    description: '',
    type: DEFAULT_TYPE,
    content: SCHEMA_TEMPLATES[DEFAULT_TYPE],
  }));
  const createSchema = useCreateSchema();

  function create(): void {
    const input = buildCreateSchemaInput(values);
    createSchema.mutate(
      { ...input, registryName: values.registryName },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Schema ${input.name} was created successfully.` });
          navigate(eventbridgePaths.schema(values.registryName, input.name));
        },
        onError: (error) => reportError(error, 'Failed to create schema'),
      },
    );
  }

  return (
    <SchemaForm
      mode="create"
      values={values}
      onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
      isSaving={createSchema.isPending}
      onSubmit={create}
      onCancel={() => navigate(eventbridgePaths.schemas(values.registryName))}
    />
  );
}
