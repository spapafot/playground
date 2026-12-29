import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Popover from '@cloudscape-design/components/popover';

import {
  formatCertificateType,
  formatKeySource,
  formatRenewalEligibility,
  statusDisplay,
} from '../acm-format';
import type { CertificateDetail } from '../acm-types';
import { CertificateStatusIndicator } from '../CertificateStatusIndicator';

const COLUMNS = 5;
const MIN_COLUMN_WIDTH_PX = 150;

export function CertificateStatusContainer({ certificate }: { certificate: CertificateDetail }) {
  const { text, explanation } = statusDisplay(certificate.status);
  const pairs = [
    {
      label: 'Status',
      value: (
        <Popover header={text} content={explanation} dismissAriaLabel="Close">
          <CertificateStatusIndicator status={certificate.status} />
        </Popover>
      ),
    },
    { label: 'In use', value: certificate.inUseBy.length > 0 ? 'Yes' : 'No' },
    {
      label: 'Renewal eligibility',
      value: formatRenewalEligibility(certificate.renewalEligibility),
    },
    { label: 'Type', value: formatCertificateType(certificate.type) },
    { label: 'Key source', value: formatKeySource(certificate.keyPairOrigin) },
  ];
  return (
    <Container header={<Header variant="h2">Certificate status</Header>}>
      {/* KeyValuePairs stops at 4 columns, and so do fixed counts: a minimum width allows 5 */}
      <ColumnLayout columns={COLUMNS} minColumnWidth={MIN_COLUMN_WIDTH_PX} variant="text-grid">
        {pairs.map((pair) => (
          <KeyValuePairs key={pair.label} items={[pair]} />
        ))}
      </ColumnLayout>
    </Container>
  );
}
