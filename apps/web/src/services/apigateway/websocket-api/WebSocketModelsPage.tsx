import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { ModelModal } from './ModelModal';
import { WebSocketApiLayout } from './WebSocketApiLayout';
import {
  useDeleteWebSocketModel,
  useWebSocketModels,
  useWebSocketRoutes,
} from './websocket-queries';
import type { WebSocketModel } from './websocket-types';

/** The dialogs keep their model, so they outlive the row the refreshed list drops. */
type OpenModal =
  | { kind: 'create' }
  | { kind: 'edit'; model: WebSocketModel }
  | { kind: 'delete'; model: WebSocketModel }
  | null;

/**
 * Built without a capture: the API's models. A route checks its messages against one with
 * "Edit request model" on the Routes page.
 */
export function WebSocketModelsPage() {
  const apiId = useParams().apiId ?? '';
  const models = useWebSocketModels(apiId);
  const routes = useWebSocketRoutes(apiId);
  const deleteModel = useDeleteWebSocketModel(apiId);
  const [modal, setModal] = useState<OpenModal>(null);

  function routesUsing(model: WebSocketModel): string {
    const keys = (routes.data ?? [])
      .filter((route) => route.requestModel === model.name)
      .map((route) => route.routeKey);
    return keys.length > 0 ? keys.join(', ') : EMPTY_VALUE;
  }

  return (
    <WebSocketApiLayout apiId={apiId}>
      {() => (
        <>
          <ResourceTable<WebSocketModel>
            title="Models"
            description="A model is a JSON schema. API Gateway answers a message that does not match the model of its route with Invalid request body."
            query={models}
            isSelectable
            getKey={(model) => model.id}
            getName={(model) => model.name}
            getSearchTexts={(model) => [model.name, model.description ?? '']}
            columnDefinitions={[
              { id: 'name', header: 'Name', cell: (model) => model.name, isRowHeader: true },
              {
                id: 'description',
                header: 'Description',
                cell: (model) => model.description ?? EMPTY_VALUE,
              },
              { id: 'contentType', header: 'Content type', cell: (model) => model.contentType },
              { id: 'usedBy', header: 'Used by', cell: routesUsing },
            ]}
            emptyTitle="No models"
            emptyDescription="Create a model to check the messages of a route."
            renderActions={(selected) => (
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selected}
                  onClick={() => selected && setModal({ kind: 'delete', model: selected })}
                >
                  Delete
                </Button>
                <Button
                  disabled={!selected}
                  onClick={() => selected && setModal({ kind: 'edit', model: selected })}
                >
                  Edit
                </Button>
                <Button variant="primary" onClick={() => setModal({ kind: 'create' })}>
                  Create model
                </Button>
              </SpaceBetween>
            )}
          />
          {modal?.kind === 'create' && (
            <ModelModal
              apiId={apiId}
              takenNames={(models.data ?? []).map((model) => model.name)}
              onDismiss={() => setModal(null)}
            />
          )}
          {modal?.kind === 'edit' && (
            <ModelModal
              apiId={apiId}
              model={modal.model}
              takenNames={[]}
              onDismiss={() => setModal(null)}
            />
          )}
          {modal?.kind === 'delete' && (
            <DeleteResourceModal
              resourceType="model"
              name={modal.model.name}
              deletion={deleteModel}
              variables={modal.model.id}
              onDismiss={() => setModal(null)}
            >
              API Gateway refuses to delete a model that a route uses.
            </DeleteResourceModal>
          )}
        </>
      )}
    </WebSocketApiLayout>
  );
}
