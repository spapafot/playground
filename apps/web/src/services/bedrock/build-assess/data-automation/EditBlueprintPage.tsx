import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { JsonEditor } from '../../../../components/JsonEditor';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { buildAssessPaths } from '../build-assess-paths';
import { useBlueprint, useUpdateBlueprintSchema } from '../build-assess-queries';
import type { Blueprint } from '../build-assess-types';
import { formatSchema, validateSchema } from './blueprint-form';
import { isMissingResource } from '../../bedrock-errors';

function EditBlueprintForm({ blueprint }: { blueprint: Blueprint }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateSchema = useUpdateBlueprintSchema();
  const [schema, setSchema] = useState(() => formatSchema(blueprint.schema));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const schemaError = hasSubmitted ? validateSchema(schema) : null;
  const detailsPath = buildAssessPaths.blueprint(blueprint.arn);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (validateSchema(schema)) return;
    updateSchema.mutate(
      { arn: blueprint.arn, schema },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Blueprint ${blueprint.name} updated.` });
          navigate(detailsPath);
        },
        onError: (error) => reportError(error, `Failed to update blueprint ${blueprint.name}`),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit blueprint</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateSchema.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <Container
          header={
            <Header
              variant="h2"
              description="A JSON schema with a class, a description and the fields to extract."
            >
              Schema
            </Header>
          }
        >
          <JsonEditor
            ariaLabel="Blueprint schema"
            value={schema}
            onChange={setSchema}
            errorText={schemaError ?? undefined}
          />
        </Container>
      </Form>
    </form>
  );
}

/** Built without a capture: UpdateBlueprint replaces the working schema. */
export function EditBlueprintPage() {
  const { blueprintArn = '' } = useParams();
  const { data: blueprint, error, isPending, refetch } = useBlueprint(blueprintArn);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Blueprint not found"
        message={`Blueprint ${blueprintArn} does not exist in the emulator.`}
        backHref={buildAssessPaths.blueprints}
        backText="Go to Custom output setup"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="blueprint" onRetry={() => void refetch()} />
    );
  }
  if (isPending || !blueprint) return <LoadingState text="Loading blueprint" />;
  return <EditBlueprintForm blueprint={blueprint} />;
}
