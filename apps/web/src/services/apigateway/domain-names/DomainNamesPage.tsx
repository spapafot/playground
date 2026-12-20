import Button from '@cloudscape-design/components/button';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { apigatewayPaths } from '../apigateway-paths';
import { API_TYPE_LABELS, formatEndpointType } from './domain-name-format';
import { DomainNameStatus } from './DomainNameStatus';
import { type DomainRef, useDeleteDomainName, useDomainNames } from './domain-names-queries';
import type { DomainNameSummary } from './domain-names-types';

/** The dialog keeps its domain name, so it outlives the row the refreshed list drops. */
type OpenModal = { kind: 'delete'; domain: DomainRef; name: string } | null;

export const DELETE_DOMAIN_NAME_WARNING =
  'Its API mappings and access associations are deleted with it.';

/** Built without a capture: the account's custom domain names of every API type. */
export function DomainNamesPage() {
  const navigate = useNavigate();
  const domainNames = useDomainNames();
  const deleteDomainName = useDeleteDomainName();
  const [modal, setModal] = useState<OpenModal>(null);

  return (
    <>
      <ResourceTable<DomainNameSummary>
        title="Custom domain names"
        variant="full-page"
        description="Serve API stages at your own domain name. The emulator serves each domain name at its own local address, with the domain's certificate."
        query={domainNames}
        isSelectable
        getKey={(domain) => `${domain.kind}:${domain.key}`}
        getName={(domain) => domain.domainName}
        getSearchTexts={(domain) => [domain.domainName, domain.domainNameId ?? '']}
        columnDefinitions={[
          {
            id: 'domainName',
            header: 'Domain name',
            cell: (domain) => {
              const href = apigatewayPaths.domainName(domain.kind, domain.key);
              return (
                <Link
                  href={href}
                  onFollow={(event) => {
                    event.preventDefault();
                    navigate(href);
                  }}
                >
                  {domain.domainName}
                </Link>
              );
            },
            isRowHeader: true,
          },
          {
            id: 'domainNameId',
            header: 'Domain name ID',
            cell: (domain) => domain.domainNameId ?? EMPTY_VALUE,
          },
          { id: 'apiType', header: 'API type', cell: (domain) => API_TYPE_LABELS[domain.kind] },
          {
            id: 'endpointType',
            header: 'Endpoint type',
            cell: (domain) => formatEndpointType(domain.endpointType),
          },
          {
            id: 'status',
            header: 'Status',
            cell: (domain) => <DomainNameStatus status={domain.status} />,
          },
          {
            id: 'apiGatewayDomainName',
            header: 'API Gateway domain name',
            cell: (domain) =>
              domain.apiGatewayDomainName ? (
                <CopyableValue
                  label="API Gateway domain name"
                  value={domain.apiGatewayDomainName}
                />
              ) : (
                EMPTY_VALUE
              ),
          },
        ]}
        emptyTitle="No custom domain names"
        emptyDescription="Add a domain name with an ACM certificate, then map API stages to it."
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              ariaLabel="Delete domain name"
              disabled={!selected}
              onClick={() =>
                selected &&
                setModal({
                  kind: 'delete',
                  domain: { kind: selected.kind, domainKey: selected.key },
                  name: selected.domainName,
                })
              }
            >
              Delete
            </Button>
            <Button variant="primary" onClick={() => navigate(apigatewayPaths.createDomainName)}>
              Add domain name
            </Button>
          </SpaceBetween>
        )}
      />
      {modal && (
        <DeleteResourceModal
          resourceType="domain name"
          name={modal.name}
          deletion={deleteDomainName}
          variables={modal.domain}
          onDismiss={() => setModal(null)}
        >
          {DELETE_DOMAIN_NAME_WARNING}
        </DeleteResourceModal>
      )}
    </>
  );
}
