import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { lightsailPaths } from '../../lightsail-paths';
import { useCertificates } from '../../lightsail-queries';
import type { CertificateSummary } from '../../lightsail-types';
import { toWebAddress } from '../../web-addresses/web-address-rules';
import {
  useAttachDistributionCertificate,
  useDetachDistributionCertificate,
} from '../networking-queries';
import type { DistributionSummary } from '../networking-types';

const ISSUED = 'ISSUED';

function certificateDomains(certificate: CertificateSummary): string {
  const names = [certificate.domainName, ...certificate.subjectAlternativeNames].filter(
    (name): name is string => Boolean(name),
  );
  return [...new Set(names)].join(', ');
}

/**
 * "Custom domains" (built without a capture): attach one ISSUED certificate of the account,
 * whose domains become the distribution's alternative domain names, or detach it.
 */
export function CustomDomainsContainer({ distribution }: { distribution: DistributionSummary }) {
  const certificates = useCertificates();
  const attach = useAttachDistributionCertificate();
  const detach = useDetachDistributionCertificate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [certificateName, setCertificateName] = useState<string | null>(null);
  const issued = (certificates.data ?? []).filter((certificate) => certificate.status === ISSUED);
  const options = issued.map((certificate) => ({
    value: certificate.name,
    label: certificate.name,
    description: certificateDomains(certificate),
  }));

  function attachCertificate(): void {
    if (!certificateName) return;
    attach.mutate(
      { name: distribution.name, certificateName },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Attached the certificate ${certificateName} to ${distribution.name}.`,
          });
          setCertificateName(null);
        },
        onError: (error) => reportError(error, `Failed to attach ${certificateName}`),
      },
    );
  }

  function detachCertificate(): void {
    detach.mutate(distribution.name, {
      onSuccess: () =>
        notify({
          type: 'success',
          content: `Detached the certificate from ${distribution.name}.`,
        }),
      onError: (error) => reportError(error, 'Failed to detach the certificate'),
    });
  }

  if (distribution.certificateName) {
    return (
      <Container
        header={
          <Header
            variant="h2"
            description="The distribution answers on these domains with the attached certificate. Point their DNS records at the default domain."
            actions={
              <Button loading={detach.isPending} onClick={detachCertificate}>
                Detach certificate
              </Button>
            }
          >
            Custom domains
          </Header>
        }
      >
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Certificate', value: distribution.certificateName },
            {
              label: 'Alternative domain names',
              value:
                distribution.alternativeDomainNames.length > 0
                  ? distribution.alternativeDomainNames.join(', ')
                  : EMPTY_VALUE,
            },
          ]}
        />
      </Container>
    );
  }

  if (distribution.webAddress) {
    return (
      <Container header={<Header variant="h2">Custom domains</Header>}>
        <Box variant="p">
          {`This distribution uses the web address ${toWebAddress(distribution.webAddress.name)}. Detach it to use custom domains instead.`}
        </Box>
      </Container>
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Attach a certificate to serve the distribution on your own domains. Only issued certificates can be attached."
        >
          Custom domains
        </Header>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">
          No certificate is attached; the distribution answers on its default domain only.
        </Box>
        <SpaceBetween direction="horizontal" size="xs" alignItems="end">
          <FormField label="Certificate">
            <Select
              selectedOption={options.find((option) => option.value === certificateName) ?? null}
              onChange={({ detail }) => setCertificateName(detail.selectedOption.value ?? null)}
              options={options}
              ariaLabel="Certificate"
              placeholder="Choose a certificate"
              statusType={
                certificates.isPending ? 'loading' : certificates.isError ? 'error' : 'finished'
              }
              loadingText="Loading certificates"
              errorText="The certificates could not be loaded."
              recoveryText="Retry"
              onLoadItems={() => void certificates.refetch()}
              empty="No issued certificates"
            />
          </FormField>
          <Button
            variant="primary"
            disabled={!certificateName}
            loading={attach.isPending}
            onClick={attachCertificate}
          >
            Attach
          </Button>
        </SpaceBetween>
        <Box variant="small">
          Create certificates on the{' '}
          <RouterLink href={lightsailPaths.certificates}>SSL/TLS certificates</RouterLink> page.
        </Box>
      </SpaceBetween>
    </Container>
  );
}
