import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { ResourceStateIndicator } from '../../components/ResourceStateIndicator';
import { formatState, stateIndicatorType } from '../../lightsail-format';
import { formatPorts, formatProtocol } from '../networking-format';
import {
  useAttachTlsCertificate,
  useDeleteTlsCertificate,
  useLoadBalancerCertificates,
  useTlsPolicies,
  useUpdateLoadBalancerAttributes,
} from '../networking-queries';
import type { LoadBalancerSummary, LoadBalancerTlsCertificate } from '../networking-types';
import { CreateCertificateModal } from './CreateCertificateModal';

// A Lightsail load balancer holds at most two certificates (the emulator refuses a third)
const MAX_CERTIFICATES = 2;
const ISSUED = 'ISSUED';

// A validated record reads SUCCESS, which the shared state map does not list
function validationStatusType(status: string | null): StatusIndicatorProps.Type {
  return status === 'SUCCESS' ? 'success' : stateIndicatorType(status);
}

function formatDomains(certificate: LoadBalancerTlsCertificate): string {
  const names = certificate.subjectAlternativeNames.length
    ? certificate.subjectAlternativeNames
    : [certificate.domainName ?? ''];
  return names.filter(Boolean).join(', ') || EMPTY_VALUE;
}

interface DeleteCertificateModalProps {
  loadBalancerName: string;
  certificate: LoadBalancerTlsCertificate;
  onDismiss: () => void;
}

function DeleteCertificateModal({
  loadBalancerName,
  certificate,
  onDismiss,
}: DeleteCertificateModalProps) {
  const deleteCertificate = useDeleteTlsCertificate();
  const { notify } = useNotifications();
  const reportError = useReportError();

  function confirm(): void {
    deleteCertificate.mutate(
      { loadBalancerName, certificateName: certificate.name, force: certificate.isAttached },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Deleted the certificate ${certificate.name}.` });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to delete ${certificate.name}`),
      },
    );
  }

  return (
    <Modal
      visible
      header={`Delete ${certificate.name}?`}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={deleteCertificate.isPending} onClick={confirm}>
                Delete
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      {certificate.isAttached
        ? `The certificate is attached, so the load balancer stops serving HTTPS on port 443. Deleting ${certificate.name} is permanent.`
        : `Deleting ${certificate.name} is permanent and cannot be undone.`}
    </Modal>
  );
}

function CertificatesSection({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  const certificates = useLoadBalancerCertificates(loadBalancer.name);
  const attach = useAttachTlsCertificate();
  const [isCreating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<LoadBalancerTlsCertificate | null>(null);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const items = certificates.data ?? [];
  const isFull = items.length >= MAX_CERTIFICATES;

  function attachCertificate(certificateName: string): void {
    attach.mutate(
      { loadBalancerName: loadBalancer.name, certificateName },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Attached ${certificateName}. ${loadBalancer.name} now serves HTTPS on port 443.`,
          }),
        onError: (error) => reportError(error, `Failed to attach ${certificateName}`),
      },
    );
  }

  if (certificates.error) {
    return (
      <ResourceErrorAlert
        error={certificates.error}
        resourceLabel="the certificates"
        onRetry={() => void certificates.refetch()}
      />
    );
  }

  const records = items.flatMap((certificate) =>
    certificate.domainValidationRecords.map((record) => ({
      ...record,
      certificateName: certificate.name,
      key: `${certificate.name}/${record.domainName ?? record.recordName ?? ''}`,
    })),
  );

  return (
    <SpaceBetween size="l">
      <Table
        items={items}
        trackBy="name"
        variant="container"
        loading={certificates.isPending}
        loadingText="Loading certificates"
        ariaLabels={{ tableLabel: 'SSL/TLS certificates' }}
        header={
          <Header
            variant="h2"
            counter={`(${items.length})`}
            description={
              isFull
                ? 'A load balancer can have at most 2 certificates. Delete one to create another.'
                : 'Create a certificate for your domains, then attach it to serve HTTPS on port 443.'
            }
            actions={
              <Button disabled={isFull} onClick={() => setCreating(true)}>
                Create certificate
              </Button>
            }
          >
            SSL/TLS certificates
          </Header>
        }
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            isRowHeader: true,
            cell: (certificate) => certificate.name,
          },
          { id: 'domains', header: 'Domains', cell: formatDomains },
          {
            id: 'status',
            header: 'Status',
            cell: (certificate) => <ResourceStateIndicator state={certificate.status} />,
          },
          {
            id: 'attached',
            header: 'Attached',
            cell: (certificate) => (certificate.isAttached ? 'Attached' : 'Not attached'),
          },
          {
            id: 'actions',
            header: 'Actions',
            cell: (certificate) => (
              <SpaceBetween direction="horizontal" size="xs">
                {!certificate.isAttached && (
                  <DoubleClickGuard>
                    <Button
                      variant="inline-link"
                      ariaLabel={`Attach ${certificate.name}`}
                      disabled={certificate.status !== ISSUED || attach.isPending}
                      onClick={() => attachCertificate(certificate.name)}
                    >
                      Attach
                    </Button>
                  </DoubleClickGuard>
                )}
                <Button
                  variant="inline-link"
                  ariaLabel={`Delete ${certificate.name}`}
                  onClick={() => setDeleting(certificate)}
                >
                  Delete
                </Button>
              </SpaceBetween>
            ),
          },
        ]}
        empty={
          <EmptyState
            title="No certificates"
            description="Create a certificate to serve HTTPS."
            action={<Button onClick={() => setCreating(true)}>Create certificate</Button>}
          />
        }
      />
      {records.length > 0 && (
        <Table
          items={records}
          trackBy="key"
          variant="container"
          ariaLabels={{ tableLabel: 'Domain validation records' }}
          header={
            <Header
              variant="h2"
              description="Lightsail validates each domain with these CNAME records in its DNS. The emulator validates without them and leaves the record value out."
            >
              Domain validation records
            </Header>
          }
          columnDefinitions={[
            { id: 'certificate', header: 'Certificate', cell: (record) => record.certificateName },
            { id: 'domain', header: 'Domain', cell: (record) => record.domainName ?? EMPTY_VALUE },
            {
              id: 'name',
              header: 'Record name',
              cell: (record) => record.recordName ?? EMPTY_VALUE,
            },
            { id: 'type', header: 'Type', cell: (record) => record.recordType ?? EMPTY_VALUE },
            { id: 'value', header: 'Value', cell: (record) => record.recordValue ?? EMPTY_VALUE },
            {
              id: 'status',
              header: 'Status',
              cell: (record) => (
                <StatusIndicator type={validationStatusType(record.validationStatus)}>
                  {formatState(record.validationStatus)}
                </StatusIndicator>
              ),
            },
          ]}
        />
      )}
      {isCreating && (
        <CreateCertificateModal
          loadBalancerName={loadBalancer.name}
          existingNames={items.map((certificate) => certificate.name)}
          onDismiss={() => setCreating(false)}
        />
      )}
      {deleting && (
        <DeleteCertificateModal
          loadBalancerName={loadBalancer.name}
          certificate={deleting}
          onDismiss={() => setDeleting(null)}
        />
      )}
    </SpaceBetween>
  );
}

function HttpsSettings({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  const policies = useTlsPolicies();
  const update = useUpdateLoadBalancerAttributes();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [draftPolicy, setDraftPolicy] = useState<string | null>(null);
  const hasHttps = loadBalancer.tlsCertificateSummaries.some(
    (certificate) => certificate.isAttached,
  );
  const defaultPolicy = policies.data?.find((policy) => policy.isDefault)?.name ?? null;
  const currentPolicy = loadBalancer.tlsPolicyName ?? defaultPolicy;
  const selectedPolicy = draftPolicy ?? currentPolicy;
  const selected = policies.data?.find((policy) => policy.name === selectedPolicy);
  const options = (policies.data ?? []).map((policy) => ({
    value: policy.name,
    label: policy.name,
    description: policy.description ?? undefined,
    tags: policy.isDefault ? ['Default'] : undefined,
  }));

  function setRedirection(enabled: boolean): void {
    update.mutate(
      { loadBalancerName: loadBalancer.name, attributes: { httpsRedirectionEnabled: enabled } },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: enabled
              ? `${loadBalancer.name} now redirects HTTP to HTTPS.`
              : `${loadBalancer.name} no longer redirects HTTP to HTTPS.`,
          }),
        onError: (error) => reportError(error, 'Failed to change HTTPS redirection'),
      },
    );
  }

  function savePolicy(): void {
    if (!selectedPolicy) return;
    update.mutate(
      { loadBalancerName: loadBalancer.name, attributes: { tlsPolicyName: selectedPolicy } },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `${loadBalancer.name} now uses the TLS policy ${selectedPolicy}.`,
          });
          setDraftPolicy(null);
        },
        onError: (error) => reportError(error, 'Failed to change the TLS policy'),
      },
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={
            hasHttps
              ? 'HTTPS is on: an attached certificate serves port 443.'
              : 'Attach a certificate to turn on HTTPS, redirection and the TLS policy.'
          }
        >
          HTTPS
        </Header>
      }
    >
      <SpaceBetween size="l">
        <DoubleClickGuard>
          <Toggle
            checked={loadBalancer.httpsRedirectionEnabled}
            disabled={!hasHttps || update.isPending}
            onChange={({ detail }) => setRedirection(detail.checked)}
            description="Sends visitors who use HTTP to the HTTPS version of your site."
          >
            Redirect HTTP to HTTPS
          </Toggle>
        </DoubleClickGuard>
        <FormField
          label="TLS security policy"
          description={
            selected
              ? `${selected.description ?? ''} Protocols: ${selected.protocols.join(', ') || EMPTY_VALUE}.`
              : 'The protocols and ciphers the load balancer accepts for HTTPS.'
          }
        >
          <SpaceBetween direction="horizontal" size="xs">
            <Select
              selectedOption={options.find((option) => option.value === selectedPolicy) ?? null}
              onChange={({ detail }) => setDraftPolicy(detail.selectedOption.value ?? null)}
              options={options}
              disabled={!hasHttps}
              ariaLabel="TLS security policy"
              statusType={policies.isPending ? 'loading' : policies.isError ? 'error' : 'finished'}
              loadingText="Loading TLS policies"
              errorText="The TLS policies could not be loaded."
            />
            <DoubleClickGuard>
              <Button
                disabled={!hasHttps || !selectedPolicy || selectedPolicy === currentPolicy}
                loading={update.isPending}
                onClick={savePolicy}
              >
                Save
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

/**
 * "Inbound traffic" (built without a capture): the protocols and ports, the load balancer's
 * SSL/TLS certificates with their validation records, HTTPS redirection and the TLS policy.
 */
export function InboundTrafficTab({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Protocols</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Protocol', value: formatProtocol(loadBalancer.protocol) },
            { label: 'Public ports', value: formatPorts(loadBalancer.publicPorts) },
            {
              label: 'Instance port',
              value:
                loadBalancer.instancePort === null
                  ? EMPTY_VALUE
                  : String(loadBalancer.instancePort),
            },
          ]}
        />
      </Container>
      <CertificatesSection loadBalancer={loadBalancer} />
      <HttpsSettings loadBalancer={loadBalancer} />
      {loadBalancer.httpsRedirectionEnabled &&
        !loadBalancer.tlsCertificateSummaries.some((certificate) => certificate.isAttached) && (
          <Alert type="warning">
            HTTPS redirection is on without an attached certificate. The emulator accepts that;
            Lightsail does not serve HTTPS until a certificate is attached.
          </Alert>
        )}
    </SpaceBetween>
  );
}
