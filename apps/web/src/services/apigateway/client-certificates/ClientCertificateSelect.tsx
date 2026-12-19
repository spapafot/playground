import Select from '@cloudscape-design/components/select';

import { useClientCertificates } from './client-certificates-queries';

const NONE = '';

/** "None" or one of the account's client certificates, newest first. */
export function ClientCertificateSelect({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (certificateId: string | null) => void;
}) {
  const certificates = useClientCertificates();
  const options = [
    { value: NONE, label: 'None' },
    ...(certificates.data ?? []).map((certificate) => ({
      value: certificate.id,
      label: certificate.id,
      description: certificate.description ?? undefined,
    })),
  ];
  // A certificate the list has not loaded yet still shows by its ID
  const selected = options.find((option) => option.value === (value ?? NONE)) ?? {
    value: value ?? NONE,
    label: value ?? 'None',
  };
  return (
    <Select
      selectedOption={selected}
      options={options}
      ariaLabel="Client certificate"
      statusType={certificates.isPending ? 'loading' : certificates.isError ? 'error' : 'finished'}
      loadingText="Loading client certificates"
      errorText="The client certificates could not be loaded."
      onChange={({ detail }) => onChange(detail.selectedOption.value || null)}
    />
  );
}
