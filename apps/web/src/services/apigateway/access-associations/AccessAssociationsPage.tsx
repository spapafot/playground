import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { apigatewayPaths } from '../apigateway-paths';
import { useAccessAssociations, useDeleteAccessAssociation } from './access-associations-queries';
import type { AccessAssociation } from './access-associations-types';
import { CreateAccessAssociationModal } from './CreateAccessAssociationModal';

/** The dialogs keep their association, so they outlive the row the refreshed list drops. */
type OpenModal = { kind: 'create' } | { kind: 'delete'; arn: string; source: string } | null;

const SOURCE_TYPE_LABELS: Record<string, string> = { VPCE: 'VPC endpoint' };

function domainNameOf(association: AccessAssociation): string {
  return association.domainKey?.split('+')[0] ?? association.domainNameArn;
}

function domainNameIdOf(association: AccessAssociation): string {
  return association.domainKey?.split('+')[1] ?? EMPTY_VALUE;
}

/** Built without a capture: which VPC endpoints can call the account's private domain names. */
export function AccessAssociationsPage() {
  const associations = useAccessAssociations();
  const deleteAssociation = useDeleteAccessAssociation();
  const [modal, setModal] = useState<OpenModal>(null);

  return (
    <>
      <ResourceTable<AccessAssociation>
        title="Domain name access associations"
        variant="full-page"
        description="A private custom domain name answers only calls through the VPC endpoints associated with it."
        query={associations}
        isSelectable
        getKey={(association) => association.arn}
        getName={(association) => association.source}
        getSearchTexts={(association) => [association.source, domainNameOf(association)]}
        columnDefinitions={[
          {
            id: 'domainName',
            header: 'Domain name',
            cell: (association) =>
              association.domainKey ? (
                <RouterLink href={apigatewayPaths.domainName('rest', association.domainKey)}>
                  {domainNameOf(association)}
                </RouterLink>
              ) : (
                association.domainNameArn
              ),
            isRowHeader: true,
          },
          { id: 'domainNameId', header: 'Domain name ID', cell: domainNameIdOf },
          {
            id: 'sourceType',
            header: 'Source type',
            cell: (association) =>
              SOURCE_TYPE_LABELS[association.sourceType] ?? association.sourceType,
          },
          { id: 'source', header: 'Source', cell: (association) => association.source },
        ]}
        emptyTitle="No domain name access associations"
        emptyDescription="Associate a VPC endpoint with a private custom domain name."
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              ariaLabel="Delete domain name access association"
              disabled={!selected}
              onClick={() =>
                selected && setModal({ kind: 'delete', arn: selected.arn, source: selected.source })
              }
            >
              Delete
            </Button>
            <Button variant="primary" onClick={() => setModal({ kind: 'create' })}>
              Create association
            </Button>
          </SpaceBetween>
        )}
      />
      {modal?.kind === 'create' && (
        <CreateAccessAssociationModal onDismiss={() => setModal(null)} />
      )}
      {modal?.kind === 'delete' && (
        <DeleteResourceModal
          resourceType="access association"
          name={modal.source}
          deletion={deleteAssociation}
          variables={modal.arn}
          onDismiss={() => setModal(null)}
        >
          The VPC endpoint can no longer call the domain name.
        </DeleteResourceModal>
      )}
    </>
  );
}
