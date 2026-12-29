import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { formatAcmDate } from '../acm-format';
import type { CertificateDetail } from '../acm-types';

const COLUMNS = 4;

export function CertificateValidity({ certificate }: { certificate: CertificateDetail }) {
  // An imported certificate was never requested or issued here
  const start =
    certificate.type === 'IMPORTED'
      ? [{ label: 'Imported at', value: formatAcmDate(certificate.importedAt) }]
      : [
          { label: 'Requested at', value: formatAcmDate(certificate.createdAt) },
          { label: 'Issued at', value: formatAcmDate(certificate.issuedAt) },
        ];
  return (
    <Container header={<Header variant="h2">Validity</Header>}>
      <KeyValuePairs
        columns={COLUMNS}
        items={[
          ...start,
          { label: 'Not before', value: formatAcmDate(certificate.notBefore) },
          { label: 'Not after', value: formatAcmDate(certificate.notAfter) },
        ]}
      />
    </Container>
  );
}
