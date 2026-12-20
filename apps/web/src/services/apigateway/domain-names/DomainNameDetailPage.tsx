import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { ResourceTags } from '../ApiTags';
import { apigatewayPaths } from '../apigateway-paths';
import { ApiMappingsTable } from './ApiMappingsTable';
import {
  API_TYPE_LABELS,
  formatEndpointType,
  formatSecurityPolicy,
  isDomainKind,
} from './domain-name-format';
import { DomainNameStatus } from './DomainNameStatus';
import { DELETE_DOMAIN_NAME_WARNING } from './DomainNamesPage';
import {
  type DomainRef,
  useDeleteDomainName,
  useDomainName,
  useSetDomainNameTags,
} from './domain-names-queries';
import type { DomainNameDetail } from './domain-names-types';
import { EditDomainNameModal } from './EditDomainNameModal';
import { EditDomainPolicyModal } from './EditDomainPolicyModal';

const DETAIL_COLUMNS = 3;

type OpenModal = 'edit' | 'delete' | 'policy' | null;

function formatPolicy(policy: string): string {
  try {
    return JSON.stringify(JSON.parse(policy), null, 2);
  } catch {
    return policy;
  }
}

function DomainNameNotFound({ name }: { name: string }) {
  return (
    <NotFoundState
      title="Domain name not found"
      message={`The domain name ${name} does not exist or was deleted.`}
      backHref={apigatewayPaths.domainNames}
      backText="Back to custom domain names"
    />
  );
}

function detailItems(domain: DomainNameDetail) {
  return [
    { label: 'Domain name', value: domain.domainName },
    ...(domain.domainNameId ? [{ label: 'Domain name ID', value: domain.domainNameId }] : []),
    { label: 'API type', value: API_TYPE_LABELS[domain.kind] },
    { label: 'Endpoint type', value: formatEndpointType(domain.endpointType) },
    { label: 'Status', value: <DomainNameStatus status={domain.status} /> },
    {
      label: 'Minimum TLS version',
      value: formatSecurityPolicy(domain.securityPolicy) ?? EMPTY_VALUE,
    },
    {
      label: 'ACM certificate',
      value: domain.certificateArn ? (
        <CopyableValue label="Certificate ARN" value={domain.certificateArn} />
      ) : (
        EMPTY_VALUE
      ),
    },
    {
      label: 'API Gateway domain name',
      value: domain.apiGatewayDomainName ? (
        <CopyableValue label="API Gateway domain name" value={domain.apiGatewayDomainName} />
      ) : (
        EMPTY_VALUE
      ),
    },
    { label: 'Hosted zone ID', value: domain.hostedZoneId ?? EMPTY_VALUE },
    ...(domain.endpointType === 'PRIVATE' ? [] : mutualTlsItems(domain)),
  ];
}

function mutualTlsItems(domain: DomainNameDetail) {
  const { mutualTls, ownershipVerificationCertificateArn } = domain;
  const status = { label: 'Mutual TLS authentication', value: mutualTls ? 'Active' : 'Inactive' };
  if (!mutualTls) return [status];
  return [
    status,
    {
      label: 'Truststore URI',
      value: <CopyableValue label="Truststore URI" value={mutualTls.truststoreUri} />,
    },
    { label: 'Truststore version', value: mutualTls.truststoreVersion ?? EMPTY_VALUE },
    {
      label: 'Ownership verification certificate',
      value: ownershipVerificationCertificateArn ? (
        <CopyableValue
          label="Ownership verification certificate ARN"
          value={ownershipVerificationCertificateArn}
        />
      ) : (
        EMPTY_VALUE
      ),
    },
  ];
}

function DomainNameContent({ domainRef }: { domainRef: DomainRef }) {
  const navigate = useNavigate();
  const { data: domain, error, isPending, isFetching, refetch } = useDomainName(domainRef);
  const deleteDomainName = useDeleteDomainName();
  const setTags = useSetDomainNameTags(domainRef);
  const [modal, setModal] = useState<OpenModal>(null);

  if (isNotFound(error))
    return <DomainNameNotFound name={domainRef.domainKey.split('+')[0] ?? ''} />;
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="domain name"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading domain name" />;

  const tabs: TabsProps.Tab[] = [
    {
      id: 'mappings',
      label: 'API mappings',
      content: <ApiMappingsTable domain={domain} isFetching={isFetching} refetch={refetch} />,
    },
    ...(domain.policy
      ? [
          {
            id: 'policy',
            label: 'Resource policy',
            content: (
              <Container
                header={
                  <Header
                    variant="h2"
                    actions={
                      <Button ariaLabel="Edit resource policy" onClick={() => setModal('policy')}>
                        Edit
                      </Button>
                    }
                  >
                    Resource policy
                  </Header>
                }
              >
                <JsonBlock
                  text={formatPolicy(domain.policy)}
                  label="Resource policy"
                  showCopyButton
                />
              </Container>
            ),
          },
        ]
      : []),
    {
      id: 'tags',
      label: 'Tags',
      content: (
        <ResourceTags
          tags={domain.tags}
          resourceName={domain.domainName}
          setTags={setTags}
          emptyDescription="No tags associated with the domain name."
        />
      ),
    },
  ];

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => setModal('delete')}>Delete</Button>
              <Button onClick={() => setModal('edit')}>Edit</Button>
            </SpaceBetween>
          }
        >
          {domain.domainName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container
          header={
            <Header
              variant="h2"
              description="Clients reach the domain name at the API Gateway domain name, sending the domain name for TLS and trusting its certificate."
            >
              Domain name details
            </Header>
          }
        >
          <KeyValuePairs columns={DETAIL_COLUMNS} items={detailItems(domain)} />
        </Container>
        <Tabs tabs={tabs} ariaLabel="Domain name" />
      </SpaceBetween>
      {modal === 'edit' && <EditDomainNameModal domain={domain} onDismiss={() => setModal(null)} />}
      {modal === 'policy' && (
        <EditDomainPolicyModal
          domain={domain}
          initialPolicy={formatPolicy(domain.policy ?? '{}')}
          onDismiss={() => setModal(null)}
        />
      )}
      {modal === 'delete' && (
        <DeleteResourceModal
          resourceType="domain name"
          name={domain.domainName}
          deletion={deleteDomainName}
          variables={domainRef}
          onDismiss={() => setModal(null)}
          onDeleted={() => navigate(apigatewayPaths.domainNames)}
        >
          {DELETE_DOMAIN_NAME_WARNING}
        </DeleteResourceModal>
      )}
    </ContentLayout>
  );
}

/** Built without a capture: one domain name with its API mappings. */
export function DomainNameDetailPage() {
  const params = useParams();
  const domainKey = params.domainKey ?? '';
  if (!isDomainKind(params.kind)) return <DomainNameNotFound name={domainKey} />;
  return (
    <DomainNameContent
      key={`${params.kind}:${domainKey}`}
      domainRef={{ kind: params.kind, domainKey }}
    />
  );
}
