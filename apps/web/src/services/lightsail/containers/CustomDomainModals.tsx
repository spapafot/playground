import Autosuggest from '@cloudscape-design/components/autosuggest';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { isChangedSinceOpened } from '../../../api/client';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications } from '../../../shell/notifications';
import { useSubmitOnce } from '../components/use-submit-once';
import { certificateDomainNames } from '../lightsail-format';
import { lightsailPaths } from '../lightsail-paths';
import { useCertificates } from '../lightsail-queries';
import {
  useAddServiceDomain,
  useAttachServiceCertificate,
  useContainerServices,
  useDetachServiceCertificate,
  useRemoveServiceDomain,
} from './containers-queries';
import type {
  ContainerServiceDetail,
  ContainerServiceDomains,
  DomainAssignment,
} from './containers-types';
import { assignableNames, customDomainError } from './custom-domain-rules';

const ISSUED = 'ISSUED';

interface CustomDomainModalProps {
  service: ContainerServiceDetail;
  onDismiss: () => void;
}

/** "Attach certificate": an issued certificate that the service doesn't have yet. */
export function AttachCertificateModal({ service, onDismiss }: CustomDomainModalProps) {
  const certificates = useCertificates();
  const attach = useAttachServiceCertificate(service.name);
  const submitOnce = useSubmitOnce(attach);
  const { notify } = useNotifications();
  const [certificateName, setCertificateName] = useState<string | null>(null);
  const [isSubmitted, setSubmitted] = useState(false);
  const attachedNames = service.publicDomainNames.map((domains) => domains.certificateName);
  const options = (certificates.data ?? [])
    .filter(({ name, status }) => status === ISSUED && !attachedNames.includes(name))
    .map((certificate) => ({
      value: certificate.name,
      label: certificate.name,
      description: certificateDomainNames(certificate).join(', '),
    }));

  function save(): void {
    setSubmitted(true);
    if (!certificateName) return;
    submitOnce(certificateName, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Attached the certificate ${certificateName} to ${service.name}.`,
        });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Attach certificate"
      saveLabel="Attach"
      saving={attach.isPending}
      onSave={save}
      onDismiss={onDismiss}
      error={dialogFailure(attach.error, 'Failed to attach the certificate')}
    >
      <FormField
        label="Certificate"
        description="Only issued certificates that are not attached yet are listed."
        constraintText={
          <>
            Create certificates on the{' '}
            <RouterLink href={lightsailPaths.certificates}>SSL/TLS certificates</RouterLink> page.
          </>
        }
        errorText={isSubmitted && !certificateName ? 'Choose a certificate.' : null}
      >
        <Select
          selectedOption={options.find((option) => option.value === certificateName) ?? null}
          onChange={({ detail }) => setCertificateName(detail.selectedOption.value ?? null)}
          options={options}
          placeholder="Choose a certificate"
          statusType={
            certificates.isPending ? 'loading' : certificates.isError ? 'error' : 'finished'
          }
          loadingText="Loading certificates"
          errorText="The certificates could not be loaded."
          recoveryText="Retry"
          onLoadItems={() => void certificates.refetch()}
          empty="No other issued certificates"
        />
      </FormField>
    </FormModal>
  );
}

/** "Add domain assignment": one domain and the attached certificate that serves it. */
export function AddDomainModal({ service, onDismiss }: CustomDomainModalProps) {
  const certificates = useCertificates();
  const services = useContainerServices();
  const addDomain = useAddServiceDomain(service.name);
  const submitOnce = useSubmitOnce(addDomain);
  const { notify } = useNotifications();
  const attachedNames = service.publicDomainNames.map((domains) => domains.certificateName);
  const [pickedName, setPickedName] = useState(attachedNames[0] ?? null);
  const [typedDomain, setTypedDomain] = useState('');
  const [isSubmitted, setSubmitted] = useState(false);

  // A certificate that was detached elsewhere is no choice any more
  const certificateName = attachedNames.find((name) => name === pickedName) ?? null;
  const certificate = certificates.data?.find(({ name }) => name === certificateName);
  const domainName = typedDomain.trim().toLowerCase();
  const domainError = customDomainError(domainName, {
    certificate,
    services: services.data ?? [service],
  });
  const isLoading = certificates.isPending || services.isPending;
  const names = assignableNames(certificate);
  // The list lies over the button that saves, so it goes away once a whole name is typed
  const suggestions = names.includes(domainName) ? [] : names;

  function save(): void {
    setSubmitted(true);
    if (!certificateName || domainError) return;
    submitOnce(
      { certificateName, domainName },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Added ${domainName} to ${service.name}.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Add domain assignment"
      saveLabel="Add assignment"
      saveDisabled={isLoading}
      saving={addDomain.isPending}
      onSave={save}
      onDismiss={onDismiss}
      error={dialogFailure(addDomain.error, `Failed to add ${domainName}`)}
    >
      <SpaceBetween size="m">
        <FormField
          label="Certificate"
          errorText={isSubmitted && !certificateName ? 'Choose a certificate.' : null}
        >
          <Select
            selectedOption={
              certificateName ? { value: certificateName, label: certificateName } : null
            }
            onChange={({ detail }) => setPickedName(detail.selectedOption.value ?? null)}
            options={attachedNames.map((name) => ({ value: name, label: name }))}
            placeholder="Choose a certificate"
          />
        </FormField>
        <FormField
          label="Domain name"
          description={
            certificate
              ? `The certificate covers ${certificateDomainNames(certificate).join(', ')}.`
              : undefined
          }
          constraintText="Then point the domain at this service with an alias record in its DNS zone."
          errorText={isSubmitted ? domainError : null}
        >
          <Autosuggest
            value={typedDomain}
            onChange={({ detail }) => setTypedDomain(detail.value)}
            options={suggestions.map((name) => ({ value: name }))}
            hideEnteredTextOption
            placeholder="www.example.com"
            empty="No domain names to suggest"
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}

interface DetachCertificateModalProps extends CustomDomainModalProps {
  /** The certificate as the table showed it. */
  domains: ContainerServiceDomains;
}

export function DetachCertificateModal({
  service,
  domains,
  onDismiss,
}: DetachCertificateModalProps) {
  const detach = useDetachServiceCertificate(service.name);
  const submitOnce = useSubmitOnce(detach);
  const { notify } = useNotifications();
  // Once a detach was refused, the dialog names the domains that the certificate has now
  const [hasConflict, setHasConflict] = useState(false);
  const { certificateName } = domains;
  const { domainNames } = hasConflict
    ? (service.publicDomainNames.find((current) => current.certificateName === certificateName) ?? {
        domainNames: [],
      })
    : domains;

  function confirm(): void {
    submitOnce(
      { certificateName, domainNames },
      {
        onError: (error) => setHasConflict(isChangedSinceOpened(error)),
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Detached the certificate ${certificateName} from ${service.name}.`,
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header={`Detach ${certificateName}?`}
      saveLabel="Detach"
      saving={detach.isPending}
      onSave={confirm}
      onDismiss={onDismiss}
      error={dialogFailure(detach.error, `Failed to detach ${certificateName}`)}
    >
      {domainNames.length > 0 ? (
        <>
          <Box variant="p">
            The container service no longer answers on these domains. The certificate itself is
            kept.
          </Box>
          <ul>
            {domainNames.map((domainName) => (
              <li key={domainName}>{domainName}</li>
            ))}
          </ul>
        </>
      ) : (
        <Box variant="p">No domain uses this certificate. The certificate itself is kept.</Box>
      )}
    </FormModal>
  );
}

interface RemoveDomainModalProps extends CustomDomainModalProps {
  assignment: DomainAssignment;
}

export function RemoveDomainModal({ service, assignment, onDismiss }: RemoveDomainModalProps) {
  const removeDomain = useRemoveServiceDomain(service.name);
  const submitOnce = useSubmitOnce(removeDomain);
  const { notify } = useNotifications();
  const { certificateName, domainName } = assignment;

  function confirm(): void {
    submitOnce(assignment, {
      onSuccess: () => {
        notify({ type: 'success', content: `Removed ${domainName} from ${service.name}.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header={`Remove ${domainName}?`}
      saveLabel="Remove"
      saving={removeDomain.isPending}
      onSave={confirm}
      onDismiss={onDismiss}
      error={dialogFailure(removeDomain.error, `Failed to remove ${domainName}`)}
    >
      The container service no longer answers on {domainName}. The certificate {certificateName}{' '}
      stays attached.
    </FormModal>
  );
}
