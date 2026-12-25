import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../../api/fresh-data';
import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../../components/FormActions';
import { JsonBlock } from '../../../../components/JsonBlock';
import { JsonEditor } from '../../../../components/JsonEditor';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { isMissingResource } from '../../bedrock-errors';
import { buildAssessPaths } from '../build-assess-paths';
import { buildAssessKeys, useBlueprint, useUpdateBlueprintSchema } from '../build-assess-queries';
import type { Blueprint } from '../build-assess-types';
import { formatSchema, validateSchema } from './blueprint-form';

function EditBlueprintForm({ blueprint }: { blueprint: Blueprint }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateSchema = useUpdateBlueprintSchema();
  const loadedBlueprint = useLoadedState(buildAssessKeys.blueprint(blueprint.arn), blueprint);
  const storedSchema = loadedBlueprint.state.schema;
  const [schema, setSchema] = useState(() => formatSchema(blueprint.schema));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isChanged = schema !== formatSchema(storedSchema);
  const schemaError = hasSubmitted && isChanged ? validateSchema(schema) : null;
  const detailsPath = buildAssessPaths.blueprint(blueprint.arn);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!isChanged) {
      navigate(detailsPath);
      return;
    }
    if (validateSchema(schema)) return;
    updateSchema.mutate(
      { arn: blueprint.arn, schema, loaded: storedSchema },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Blueprint ${blueprint.name} updated.` });
          navigate(detailsPath);
        },
        onError: (error) => loadedBlueprint.reloadAfter(error),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit blueprint</Header>}
        errorText={saveFailure(updateSchema.error, 'Failed to update blueprint')?.content}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateSchema.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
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
          {loadedBlueprint.hasChanged && (
            <ChangedElsewhereAlert setting="The schema">
              Saving again replaces the stored schema with yours.
              <ExpandableSection headerText="Stored schema">
                <JsonBlock text={formatSchema(storedSchema)} label="Stored schema" />
              </ExpandableSection>
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture: UpdateBlueprint replaces the working schema. */
export function EditBlueprintPage() {
  const { blueprintArn = '' } = useParams();
  const query = useBlueprint(blueprintArn);
  const { error, refetch } = query;
  const blueprint = freshData(query);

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
  if (blueprint) return <EditBlueprintForm blueprint={blueprint} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="blueprint" onRetry={() => void refetch()} />
    );
  }
  return <LoadingState text="Loading blueprint" />;
}
