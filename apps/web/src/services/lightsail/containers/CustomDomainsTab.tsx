import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { certificateDomainNames } from '../lightsail-format';
import { lightsailPaths } from '../lightsail-paths';
import { useCertificates } from '../lightsail-queries';
import { isContainerServiceTransitional } from './containers-queries';
import type {
  ContainerServiceDetail,
  ContainerServiceDomains,
  DomainAssignment,
} from './containers-types';
import { domainAssignments, MAX_CUSTOM_DOMAINS } from './custom-domain-rules';
import {
  AddDomainModal,
  AttachCertificateModal,
  DetachCertificateModal,
  RemoveDomainModal,
} from './CustomDomainModals';

const BUSY_REASON = 'The container service has not finished its last change.';

type OpenDialog =
  | { kind: 'attach' | 'add' }
  | { kind: 'detach'; domains: ContainerServiceDomains }
  | { kind: 'remove'; assignment: DomainAssignment };

function noDomainReason(service: ContainerServiceDetail, domainCount: number): string | undefined {
  if (service.publicDomainNames.length === 0) return 'Attach a certificate first.';
  if (domainCount >= MAX_CUSTOM_DOMAINS) {
    return `A container service has at most ${MAX_CUSTOM_DOMAINS} custom domains.`;
  }
  return undefined;
}

/**
 * The Custom domains tab (built without a capture; its buttons are those of the AWS docs): the
 * attached certificates, then the domains that they serve.
 */
export function CustomDomainsTab({ service }: { service: ContainerServiceDetail }) {
  const followLink = useFollowLink();
  const certificates = useCertificates();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const assignments = domainAssignments(service.publicDomainNames);
  const busyReason = isContainerServiceTransitional(service.state) ? BUSY_REASON : undefined;
  const addDisabledReason = busyReason ?? noDomainReason(service, assignments.length);
  const certificateOf = (certificateName: string) =>
    certificates.data?.find((certificate) => certificate.name === certificateName);
  const closeDialog = () => setDialog(null);

  return (
    <SpaceBetween size="l">
      <Table
        items={service.publicDomainNames}
        trackBy="certificateName"
        variant="container"
        ariaLabels={{ tableLabel: 'Attached certificates' }}
        header={
          <Header
            variant="h2"
            counter={`(${service.publicDomainNames.length})`}
            description="A custom domain needs an SSL/TLS certificate that covers it. Only issued certificates can be attached."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button href={lightsailPaths.createCertificate} onFollow={followLink}>
                  Create certificate
                </Button>
                <Button
                  disabled={busyReason !== undefined}
                  disabledReason={busyReason}
                  onClick={() => setDialog({ kind: 'attach' })}
                >
                  Attach certificate
                </Button>
              </SpaceBetween>
            }
          >
            Attached certificates
          </Header>
        }
        columnDefinitions={[
          {
            id: 'certificate',
            header: 'Certificate',
            isRowHeader: true,
            cell: ({ certificateName }) => (
              <RouterLink href={lightsailPaths.certificates}>{certificateName}</RouterLink>
            ),
          },
          {
            id: 'covers',
            header: 'Valid for',
            cell: ({ certificateName }) => {
              const certificate = certificateOf(certificateName);
              return certificate ? certificateDomainNames(certificate).join(', ') : EMPTY_VALUE;
            },
          },
          {
            id: 'expires',
            header: 'Expires',
            cell: ({ certificateName }) =>
              formatDateTime(certificateOf(certificateName)?.notAfter ?? null),
          },
          {
            id: 'actions',
            header: 'Actions',
            cell: (domains) => (
              <Button
                variant="inline-link"
                ariaLabel={`Detach ${domains.certificateName}`}
                disabled={busyReason !== undefined}
                disabledReason={busyReason}
                onClick={() => setDialog({ kind: 'detach', domains })}
              >
                Detach
              </Button>
            ),
          },
        ]}
        empty={
          <EmptyState
            title="No attached certificates"
            description="The container service answers on its public domain only."
          />
        }
      />
      <Table
        items={assignments}
        trackBy={({ certificateName, domainName }) => `${certificateName}/${domainName}`}
        variant="container"
        ariaLabels={{ tableLabel: 'Custom domains' }}
        header={
          <Header
            variant="h2"
            counter={`(${assignments.length}/${MAX_CUSTOM_DOMAINS})`}
            description="Point each domain at the container service with an alias record in its DNS zone."
            actions={
              <Button
                disabled={addDisabledReason !== undefined}
                disabledReason={addDisabledReason}
                onClick={() => setDialog({ kind: 'add' })}
              >
                Add domain assignment
              </Button>
            }
          >
            Custom domains
          </Header>
        }
        columnDefinitions={[
          {
            id: 'domain',
            header: 'Domain name',
            isRowHeader: true,
            cell: ({ domainName }) => domainName,
          },
          {
            id: 'certificate',
            header: 'Certificate',
            cell: ({ certificateName }) => certificateName,
          },
          {
            id: 'actions',
            header: 'Actions',
            cell: (assignment) => (
              <Button
                variant="inline-link"
                ariaLabel={`Remove ${assignment.domainName}`}
                disabled={busyReason !== undefined}
                disabledReason={busyReason}
                onClick={() => setDialog({ kind: 'remove', assignment })}
              >
                Remove
              </Button>
            ),
          },
        ]}
        empty={
          <EmptyState
            title="No custom domains"
            description="Attach a certificate, then assign the domains that it covers."
          />
        }
      />
      {dialog?.kind === 'attach' && (
        <AttachCertificateModal service={service} onDismiss={closeDialog} />
      )}
      {dialog?.kind === 'add' && <AddDomainModal service={service} onDismiss={closeDialog} />}
      {dialog?.kind === 'detach' && (
        <DetachCertificateModal
          service={service}
          domains={dialog.domains}
          onDismiss={closeDialog}
        />
      )}
      {dialog?.kind === 'remove' && (
        <RemoveDomainModal
          service={service}
          assignment={dialog.assignment}
          onDismiss={closeDialog}
        />
      )}
    </SpaceBetween>
  );
}
