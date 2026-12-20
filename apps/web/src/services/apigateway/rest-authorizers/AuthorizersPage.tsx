import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { apigatewayPaths } from '../apigateway-paths';
import { formatAuthorizerType } from '../rest-method/method-request-model';
import { RestApiLayout } from '../rest-api/RestApiLayout';
import { formatAuthorizerTarget } from './authorizer-form-model';
import { useDeleteAuthorizer, useRestAuthorizers } from './rest-authorizers-queries';
import type { RestAuthorizer } from './rest-authorizers-types';
import { TestAuthorizerModal } from './TestAuthorizerModal';

/** The modal keeps its authorizer, so it outlives the row the refreshed list drops. */
type OpenModal = { kind: 'delete' | 'test'; authorizer: RestAuthorizer } | null;

function formatType(authorizer: RestAuthorizer): string {
  if (authorizer.type === 'TOKEN') return 'Lambda (Token)';
  if (authorizer.type === 'REQUEST') return 'Lambda (Request)';
  return formatAuthorizerType(authorizer.type);
}

function formatTtl(authorizer: RestAuthorizer): string {
  const ttl = authorizer.resultTtlInSeconds;
  if (ttl === null) return EMPTY_VALUE;
  return ttl === 0 ? 'Caching off' : `${ttl} seconds`;
}

function AuthorizersContent({ apiId }: { apiId: string }) {
  const navigate = useNavigate();
  const query = useRestAuthorizers(apiId);
  const deletion = useDeleteAuthorizer(apiId);
  const [modal, setModal] = useState<OpenModal>(null);
  const createButton = (
    <Button variant="primary" onClick={() => navigate(apigatewayPaths.restCreateAuthorizer(apiId))}>
      Create authorizer
    </Button>
  );

  return (
    <>
      <ResourceTable<RestAuthorizer>
        title="Authorizers"
        variant="container"
        query={query}
        isSelectable
        getKey={(authorizer) => authorizer.id}
        getName={(authorizer) => authorizer.name}
        getSearchTexts={(authorizer) => [authorizer.name, authorizer.id]}
        description="Authorizers control access to the API's methods. Choose one on a method's Method request tab."
        columnDefinitions={[
          {
            id: 'name',
            header: 'Authorizer name',
            cell: (authorizer) => authorizer.name,
            sortingField: 'name',
            isRowHeader: true,
            // The widths add up to the table's width at 1440 px with the side navigation open.
            width: 150,
          },
          { id: 'id', header: 'Authorizer ID', cell: (authorizer) => authorizer.id, width: 120 },
          {
            id: 'type',
            header: 'Authorizer type',
            cell: formatType,
            width: 160,
          },
          {
            id: 'target',
            header: 'Lambda function or user pools',
            cell: formatAuthorizerTarget,
            width: 190,
          },
          {
            id: 'source',
            header: 'Identity source',
            cell: (authorizer) => authorizer.identitySource || EMPTY_VALUE,
            width: 220,
          },
          { id: 'ttl', header: 'Authorization caching', cell: formatTtl, width: 170 },
        ]}
        emptyTitle="No authorizers"
        emptyDescription="Create an authorizer to control access to the API's methods."
        emptyAction={createButton}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && setModal({ kind: 'test', authorizer: selected })}
            >
              Test authorizer
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setModal({ kind: 'delete', authorizer: selected })}
            >
              Delete
            </Button>
            <Button
              disabled={!selected}
              onClick={() =>
                selected && navigate(apigatewayPaths.restEditAuthorizer(apiId, selected.id))
              }
            >
              Edit
            </Button>
            {createButton}
          </SpaceBetween>
        )}
      />
      {modal?.kind === 'delete' && (
        <DeleteResourceModal
          resourceType="authorizer"
          name={modal.authorizer.name}
          deletion={deletion}
          variables={modal.authorizer.id}
          onDismiss={() => setModal(null)}
        >
          Methods that use the authorizer have to be changed first.
        </DeleteResourceModal>
      )}
      {modal?.kind === 'test' && (
        <TestAuthorizerModal
          apiId={apiId}
          authorizer={modal.authorizer}
          onDismiss={() => setModal(null)}
        />
      )}
    </>
  );
}

/** Built without a capture: the console's authorizer list as a table, with Test authorizer. */
export function AuthorizersPage() {
  const { apiId = '' } = useParams();
  return <RestApiLayout apiId={apiId}>{() => <AuthorizersContent apiId={apiId} />}</RestApiLayout>;
}
