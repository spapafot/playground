import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { firstFreeName } from '../../../../utils/first-free-name';
import { resourceNameError } from '../../instances/create/create-instance-model';
import {
  alternativeNamesError,
  DEFAULT_CERTIFICATE_PREFIX,
  domainNameError,
  MAX_ALTERNATIVE_NAMES,
  splitNames,
} from '../networking-format';
import { useCreateTlsCertificate } from '../networking-queries';

interface CreateCertificateModalProps {
  loadBalancerName: string;
  existingNames: readonly string[];
  onDismiss: () => void;
}

/**
 * "Create SSL/TLS certificate" for a load balancer (built without a capture): a name, the
 * primary domain and up to 9 alternative names. The emulator issues it within a second.
 */
export function CreateCertificateModal({
  loadBalancerName,
  existingNames,
  onDismiss,
}: CreateCertificateModalProps) {
  const [certificateName, setCertificateName] = useState(() =>
    firstFreeName(DEFAULT_CERTIFICATE_PREFIX, existingNames),
  );
  const [domainName, setDomainName] = useState('');
  const [alternativeNames, setAlternativeNames] = useState('');
  const [isSubmitted, setSubmitted] = useState(false);
  const create = useCreateTlsCertificate();
  const { notify } = useNotifications();
  const reportError = useReportError();

  const trimmedName = certificateName.trim();
  const nameError =
    resourceNameError(certificateName, 'Enter a certificate name.') ??
    (existingNames.includes(trimmedName)
      ? `A certificate named ${trimmedName} already exists.`
      : null);
  const domainError = domainNameError(domainName);
  const alternativesError = alternativeNamesError(alternativeNames, domainName);

  function confirm(): void {
    setSubmitted(true);
    if (nameError || domainError || alternativesError) return;
    create.mutate(
      {
        loadBalancerName,
        certificate: {
          certificateName: trimmedName,
          domainName: domainName.trim(),
          alternativeNames: splitNames(alternativeNames),
        },
      },
      {
        onSuccess: (certificate) => {
          notify({
            type: 'success',
            content: `Created the certificate ${certificate.name}. Attach it once it is issued.`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to create the certificate ${trimmedName}`),
      },
    );
  }

  return (
    <Modal
      visible
      header="Create SSL/TLS certificate"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={create.isPending} onClick={confirm}>
                Create
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <Box variant="p">
          The certificate encrypts traffic between your users and the load balancer. Lightsail
          validates each domain with a CNAME record; the emulator validates without one and issues
          the certificate within a second.
        </Box>
        <FormField
          label="Primary domain"
          constraintText="Lightsail does not support wildcard domains in a certificate."
          errorText={isSubmitted ? domainError : null}
        >
          <Input
            value={domainName}
            onChange={({ detail }) => setDomainName(detail.value)}
            placeholder="example.com"
            ariaLabel="Primary domain"
          />
        </FormField>
        <FormField
          label="Alternative domain names - optional"
          description="Other domains or subdomains the certificate covers, separated by commas or new lines."
          constraintText={`Up to ${MAX_ALTERNATIVE_NAMES} names, without wildcards.`}
          errorText={isSubmitted ? alternativesError : null}
        >
          <Textarea
            value={alternativeNames}
            onChange={({ detail }) => setAlternativeNames(detail.value)}
            placeholder="www.example.com"
            ariaLabel="Alternative domain names"
            rows={3}
          />
        </FormField>
        <FormField
          label="Certificate name"
          constraintText="Letters, numbers, underscores and hyphens."
          errorText={isSubmitted ? nameError : null}
        >
          <Input
            value={certificateName}
            onChange={({ detail }) => setCertificateName(detail.value)}
            ariaLabel="Certificate name"
          />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
