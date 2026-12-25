import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { LoadingState } from '../../../components/LoadingState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import { buildUpdateSchemaInput, type SchemaFormValues } from './schema-form-model';
import { SchemaForm } from './SchemaForm';
import type { SchemaDetail, SchemaType } from './schema-types';
import { schemaKeys, useSchema, useUpdateSchema } from './schemas-queries';

function toFormValues(schema: SchemaDetail): SchemaFormValues {
  return {
    name: schema.name,
    registryName: schema.registryName,
    description: schema.description ?? '',
    type: schema.type as SchemaType,
    content: schema.content,
  };
}

/** What the fields say, to name the stored values that a save replaces. */
function describeSchema({ description, type, content }: SchemaFormValues): FieldTexts {
  return { Description: description, 'Schema type': type, Content: content };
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
  const schemaKey = schemaKeys.schemaVersion(schema.registryName, schema.name);
  const form = useEditForm(schemaKey, schema, toFormValues, {
    // The content is written in the format that the type names
    reapply: (opened, current, reopened) =>
      reapplyFields(opened, current, reopened, [['type', 'content']]),
    describe: describeSchema,
  });
  const openDetails = () => navigate(eventbridgePaths.schema(schema.registryName, schema.name));

  function save(): void {
    if (isSameValue(form.values, form.opened)) {
      openDetails();
      return;
    }
    updateSchema.mutate(buildUpdateSchemaInput(form.values, form.opened, form.state), {
      onSuccess: ({ version }) => {
        notify({
          type: 'success',
          content: `Schema ${schema.name} was saved as version ${version}.`,
        });
        openDetails();
      },
      onError: (error) => {
        if (!form.reloadAfter(error)) reportError(error, 'Failed to save schema');
      },
    });
  }

  return (
    <SchemaForm
      mode="edit"
      values={form.values}
      onChange={form.change}
      nextVersion={nextVersionOf(form.state)}
      notice={
        form.hasChanged && <ChangedFieldsAlert setting="The schema" replaced={form.replaced} />
      }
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
  const schema = freshData(query);
  if (schema) return <EditSchemaForm schema={schema} />;
  return (
    <ResourcePage
      resourceType="schema"
      name={schemaName}
      query={query}
      backHref={eventbridgePaths.schemas(registry)}
      backText="Schemas"
    >
      {() => <LoadingState text="Loading schema" />}
    </ResourcePage>
  );
}
