import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import { buildUpdateSchemaInput, type SchemaFormValues } from './schema-form-model';
import { SchemaForm } from './SchemaForm';
import type { SchemaDetail, SchemaType } from './schema-types';
import { useSchema, useUpdateSchema } from './schemas-queries';

function toFormValues(schema: SchemaDetail): SchemaFormValues {
  return {
    name: schema.name,
    registryName: schema.registryName,
    description: schema.description ?? '',
    type: schema.type as SchemaType,
    content: schema.content,
  };
}

/** The highest version number plus one: EventBridge numbers versions in order. */
function nextVersionOf(schema: SchemaDetail): number {
  return Math.max(0, ...schema.versions.map(({ version }) => Number(version) || 0)) + 1;
}

function EditSchemaForm({ schema }: { schema: SchemaDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateSchema = useUpdateSchema(schema.registryName, schema.name);
  const [initialValues] = useState(() => toFormValues(schema));
  const openDetails = () => navigate(eventbridgePaths.schema(schema.registryName, schema.name));

  function save(values: SchemaFormValues): void {
    updateSchema.mutate(buildUpdateSchemaInput(values, initialValues), {
      onSuccess: ({ version }) => {
        notify({
          type: 'success',
          content: `Schema ${schema.name} was saved as version ${version}.`,
        });
        openDetails();
      },
      onError: (error) => reportError(error, 'Failed to save schema'),
    });
  }

  return (
    <SchemaForm
      mode="edit"
      initialValues={initialValues}
      nextVersion={nextVersionOf(schema)}
      isSaving={updateSchema.isPending}
      onSubmit={save}
      onCancel={openDetails}
    />
  );
}

export function EditSchemaPage() {
  const { registry = '', schema: schemaName = '' } = useParams();
  const query = useSchema(registry, schemaName, undefined);

  // The form brings its own heading
  if (query.data) return <EditSchemaForm schema={query.data} />;
  return (
    <ResourcePage
      resourceType="schema"
      name={schemaName}
      query={query}
      backHref={eventbridgePaths.schemas(registry)}
      backText="Schemas"
    >
      {() => null}
    </ResourcePage>
  );
}
