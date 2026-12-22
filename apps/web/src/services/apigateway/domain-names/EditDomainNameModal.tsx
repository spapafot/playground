import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { CertificateSelect } from '../../../components/CertificateSelect';
import { useFormFlash } from '../use-form-flash';
import { useUpdateDomainName } from './domain-names-queries';
import type { DomainNameDetail, SecurityPolicy } from './domain-names-types';
import {
  hasMutualTlsErrors,
  mutualTlsValuesOf,
  toMutualTlsInput,
  truststoreErrorOf,
  validateMutualTls,
} from './mutual-tls-model';
import { MutualTlsFields } from './MutualTlsFields';

const TLS_ITEMS = [
  { value: 'TLS_1_2', label: 'TLS 1.2 (recommended)' },
  { value: 'TLS_1_0', label: 'TLS 1.0' },
];

/**
 * Built without a capture: the certificate, minimum TLS version and, for regional domain names,
 * mutual TLS. Mount it only while open.
 */
export function EditDomainNameModal({
  domain,
  onDismiss,
}: {
  domain: DomainNameDetail;
  onDismiss: () => void;
}) {
  const flash = useFormFlash('apigateway-domain-names-edit-domain-name-modal');
  const update = useUpdateDomainName({ kind: domain.kind, domainKey: domain.key });
  const [certificateArn, setCertificateArn] = useState(domain.certificateArn);
  const [securityPolicy, setSecurityPolicy] = useState<SecurityPolicy>(
    domain.securityPolicy === 'TLS_1_0' ? 'TLS_1_0' : 'TLS_1_2',
  );
  const [mutualTls, setMutualTls] = useState(() => mutualTlsValuesOf(domain));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [truststoreError, setTruststoreError] = useState<string>();
  const isRegional = domain.endpointType !== 'PRIVATE';
  const certificateError = certificateArn ? undefined : 'Choose an ACM certificate.';
  const mutualTlsErrors = validateMutualTls(mutualTls);

  function save(): void {
    setHasSubmitted(true);
    if (!certificateArn || hasMutualTlsErrors(mutualTlsErrors)) return;
    update.mutate(
      { certificateArn, securityPolicy, ...toMutualTlsInput(mutualTls) },
      {
        onSuccess: () => {
          flash.reportSuccess(`Successfully updated domain name ${domain.domainName}.`);
          onDismiss();
        },
        onError: (error) => {
          const message = truststoreErrorOf(error);
          if (message) setTruststoreError(message);
          else flash.reportFailure(error, `Failed to update domain name ${domain.domainName}`);
        },
      },
    );
  }

  return (
    <Modal
      visible
      header="Edit domain name"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={update.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <FormField label="ACM certificate" errorText={hasSubmitted ? certificateError : undefined}>
          <CertificateSelect
            notIssuedReason="API Gateway needs an issued certificate."
            certificateArn={certificateArn}
            invalid={hasSubmitted && certificateError !== undefined}
            onChange={setCertificateArn}
          />
        </FormField>
        {domain.kind === 'rest' && (
          <FormField label="Minimum TLS version">
            <RadioGroup
              value={securityPolicy}
              items={TLS_ITEMS}
              ariaLabel="Minimum TLS version"
              onChange={({ detail }) => setSecurityPolicy(detail.value as SecurityPolicy)}
            />
          </FormField>
        )}
        {isRegional && (
          <MutualTlsFields
            values={mutualTls}
            errors={{
              ...(hasSubmitted ? mutualTlsErrors : {}),
              truststoreUri: (hasSubmitted && mutualTlsErrors.truststoreUri) || truststoreError,
            }}
            onChange={(values) => {
              setMutualTls(values);
              setTruststoreError(undefined);
            }}
          />
        )}
      </SpaceBetween>
    </Modal>
  );
}
