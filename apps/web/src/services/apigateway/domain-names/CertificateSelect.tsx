import Select from '@cloudscape-design/components/select';

import { useAcmCertificates } from './domain-names-queries';

const ISSUED = 'ISSUED';

function statusLabel(status: string | null): string {
  return (status ?? 'Unknown').toLowerCase().replace(/_/g, ' ');
}

/** The account's ACM certificates; only issued ones can serve a domain name. */
export function CertificateSelect({
  certificateArn,
  invalid,
  ariaLabel = 'ACM certificate',
  onChange,
}: {
  certificateArn: string | null;
  invalid?: boolean;
  ariaLabel?: string;
  onChange: (certificateArn: string | null) => void;
}) {
  const certificates = useAcmCertificates();
  const options = (certificates.data ?? []).map((certificate) => ({
    value: certificate.arn,
    label: certificate.domainName,
    description: certificate.arn,
    labelTag: certificate.status === ISSUED ? undefined : statusLabel(certificate.status),
    disabled: certificate.status !== ISSUED,
    disabledReason: 'API Gateway needs an issued certificate.',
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
