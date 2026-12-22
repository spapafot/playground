import Select from '@cloudscape-design/components/select';
import { useQuery } from '@tanstack/react-query';

import { certificateOptionsQueryKey, listCertificateOptions } from './certificate-options';

const ISSUED = 'ISSUED';

function statusLabel(status: string | null): string {
  return (status ?? 'Unknown').toLowerCase().replace(/_/g, ' ');
}

/** The account's ACM certificates; only issued ones can serve TLS. */
export function CertificateSelect({
  certificateArn,
  invalid,
  ariaLabel = 'ACM certificate',
  notIssuedReason = 'Only an issued certificate can be used.',
  onChange,
}: {
  certificateArn: string | null;
  invalid?: boolean;
  ariaLabel?: string;
  /** Why a certificate that is not issued cannot be chosen, in the words of the service. */
  notIssuedReason?: string;
  onChange: (certificateArn: string | null) => void;
}) {
  const certificates = useQuery({
    queryKey: certificateOptionsQueryKey,
    queryFn: listCertificateOptions,
  });
  const options = (certificates.data ?? []).map((certificate) => ({
    value: certificate.arn,
    label: certificate.domainName,
    description: certificate.arn,
    labelTag: certificate.status === ISSUED ? undefined : statusLabel(certificate.status),
    disabled: certificate.status !== ISSUED,
    disabledReason: notIssuedReason,
  }));
  let statusType: 'loading' | 'error' | 'finished' = 'finished';
  if (certificates.isPending) statusType = 'loading';
  else if (certificates.isError) statusType = 'error';
  return (
    <Select
      selectedOption={options.find((option) => option.value === certificateArn) ?? null}
      options={options}
      placeholder="Choose a certificate"
      ariaLabel={ariaLabel}
      filteringType="auto"
      invalid={invalid}
      statusType={statusType}
      loadingText="Loading certificates"
      errorText="The certificates could not be loaded."
      empty="No certificates in ACM"
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? null)}
    />
  );
}
