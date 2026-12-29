import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQuery } from '@tanstack/react-query';

import { acmPaths } from '../services/acm/acm-paths';
import { certificateOptionsQueryKey, listCertificateOptions } from './certificate-options';

const NEW_CERTIFICATE_LINKS = [
  { label: 'Request certificate', href: acmPaths.requestCertificate },
  { label: 'Import certificate', href: acmPaths.importCertificate },
];

/**
 * Next to a CertificateSelect: opens the forms of ACM in a new tab, and loads the list again. An
 * imported certificate can be used at once, a requested one only after its validation.
 */
export function CertificateActions() {
  const certificates = useQuery({
    queryKey: certificateOptionsQueryKey,
    queryFn: listCertificateOptions,
  });
  return (
    <SpaceBetween direction="horizontal" size="xs">
      <Button
        iconName="refresh"
        formAction="none"
        ariaLabel="Refresh certificates"
        loading={certificates.isFetching}
        onClick={() => void certificates.refetch()}
      />
      {NEW_CERTIFICATE_LINKS.map(({ label, href }) => (
        <Button key={href} href={href} target="_blank" iconName="external" iconAlign="right">
          {label}
        </Button>
      ))}
    </SpaceBetween>
  );
}
