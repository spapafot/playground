import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { JsonBlock } from '../../../components/JsonBlock';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { apigatewayPaths } from '../apigateway-paths';
import { RestApiLayout } from '../rest-api/RestApiLayout';
import { formatSchema } from './model-form-model';
import { useDeleteModel, useRestModels } from './rest-models-queries';
import type { RestModel } from './rest-models-types';

/** The modal keeps its model, so it outlives the row the refreshed list drops. */
type OpenModal = { kind: 'delete'; name: string } | null;

function ModelsContent({ apiId }: { apiId: string }) {
  const navigate = useNavigate();
  const query = useRestModels(apiId);
  const deletion = useDeleteModel(apiId);
  const [modal, setModal] = useState<OpenModal>(null);
  const [shownName, setShownName] = useState<string | null>(null);
  const shown = query.data?.find((model) => model.name === shownName);
  const createButton = (
    <Button variant="primary" onClick={() => navigate(apigatewayPaths.restCreateModel(apiId))}>
      Create model
    </Button>
  );

  return (
    <SpaceBetween size="l">
      <ResourceTable<RestModel>
        title="Models"
        variant="container"
        query={query}
        isSelectable
        getKey={(model) => model.name}
        getName={(model) => model.name}
        getSearchTexts={(model) => [model.name, model.description ?? '', model.contentType]}
        description="Models describe request and response bodies with a JSON schema."
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: (model) => (
              <Button variant="inline-link" onClick={() => setShownName(model.name)}>
                {model.name}
              </Button>
            ),
            sortingField: 'name',
            isRowHeader: true,
          },
          { id: 'contentType', header: 'Content type', cell: (model) => model.contentType },
          {
            id: 'description',
            header: 'Description',
            cell: (model) => model.description || EMPTY_VALUE,
          },
        ]}
        emptyTitle="No models"
        emptyDescription="Create a model to describe a request or response body."
        emptyAction={createButton}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && setModal({ kind: 'delete', name: selected.name })}
            >
              Delete
            </Button>
            <Button
              disabled={!selected}
              onClick={() =>
                selected && navigate(apigatewayPaths.restEditModel(apiId, selected.name))
              }
            >
              Edit
            </Button>
            {createButton}
          </SpaceBetween>
        )}
      />
      {shown && (
        <Container header={<Header variant="h2">{`Model schema: ${shown.name}`}</Header>}>
          <JsonBlock text={formatSchema(shown.schema)} label={`Model schema ${shown.name}`} />
        </Container>
      )}
      {modal && (
        <DeleteResourceModal
          resourceType="model"
          name={modal.name}
          deletion={deletion}
          variables={modal.name}
          onDismiss={() => setModal(null)}
        >
          Methods that use the model have to be changed first.
        </DeleteResourceModal>
      )}
    </SpaceBetween>
  );
}

/** Built without a capture: the console's model list as a table, with the chosen schema. */
export function ModelsPage() {
  const { apiId = '' } = useParams();
  return <RestApiLayout apiId={apiId}>{() => <ModelsContent apiId={apiId} />}</RestApiLayout>;
}
