import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { apigatewayPaths } from '../apigateway-paths';
import { ApiMappingModal } from './ApiMappingModal';
import { formatMappingPath } from './domain-name-format';
import { useDeleteApiMapping } from './domain-names-queries';
import type { ApiMapping, DomainNameDetail } from './domain-names-types';

/** The dialogs keep their mapping, so they outlive the row the refreshed list drops. */
type OpenModal =
  | { kind: 'add' }
  | { kind: 'edit'; mapping: ApiMapping }
  | { kind: 'delete'; mapping: ApiMapping }
  | null;

export function ApiMappingsTable({
  domain,
  isFetching,
  refetch,
}: {
  domain: DomainNameDetail;
  isFetching: boolean;
  refetch: () => Promise<unknown>;
}) {
  const deleteMapping = useDeleteApiMapping({ kind: domain.kind, domainKey: domain.key });
  const [modal, setModal] = useState<OpenModal>(null);
  const apiHref = (apiId: string) =>
    domain.kind === 'http' ? apigatewayPaths.httpApi(apiId) : apigatewayPaths.restApi(apiId);

  return (
    <>
      <ResourceTable<ApiMapping>
        title="API mappings"
        description={`Each mapping serves one API stage at a path of https://${domain.domainName}.`}
        query={{ data: domain.mappings, error: null, isPending: false, isFetching, refetch }}
        isSelectable
        getKey={(mapping) => mapping.id}
        getName={(mapping) => formatMappingPath(mapping.path)}
        getSearchTexts={(mapping) => [mapping.path, mapping.apiName ?? '', mapping.stage]}
        columnDefinitions={[
          {
            id: 'path',
            header: 'Path',
            cell: (mapping) => formatMappingPath(mapping.path),
            isRowHeader: true,
          },
          {
            id: 'api',
            header: 'API',
            cell: (mapping) => (
              <RouterLink href={apiHref(mapping.apiId)}>
                {mapping.apiName ?? mapping.apiId}
              </RouterLink>
            ),
          },
          { id: 'stage', header: 'Stage', cell: (mapping) => mapping.stage },
        ]}
        emptyTitle="No API mappings"
        emptyDescription="Map an API stage to serve it at this domain name."
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              ariaLabel="Delete API mapping"
              disabled={!selected}
              onClick={() => selected && setModal({ kind: 'delete', mapping: selected })}
            >
              Delete
            </Button>
            <Button
              ariaLabel="Edit API mapping"
              disabled={!selected}
              onClick={() => selected && setModal({ kind: 'edit', mapping: selected })}
            >
              Edit
            </Button>
            <Button variant="primary" onClick={() => setModal({ kind: 'add' })}>
              Add API mapping
            </Button>
          </SpaceBetween>
        )}
      />
      {modal?.kind === 'add' && (
        <ApiMappingModal domain={domain} onDismiss={() => setModal(null)} />
      )}
      {modal?.kind === 'edit' && (
        <ApiMappingModal domain={domain} mapping={modal.mapping} onDismiss={() => setModal(null)} />
      )}
      {modal?.kind === 'delete' && (
        <DeleteResourceModal
          resourceType="API mapping"
          name={formatMappingPath(modal.mapping.path)}
          deletion={deleteMapping}
          variables={modal.mapping.id}
          onDismiss={() => setModal(null)}
        />
      )}
    </>
  );
}
