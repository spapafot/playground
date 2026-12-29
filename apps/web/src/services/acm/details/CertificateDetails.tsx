import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';

import { CopyableValue } from '../../../components/CopyableValue';
import { EMPTY_VALUE } from '../../../config';
import {
  accountOf,
  formatExportOption,
  formatKeyAlgorithm,
  formatSignatureAlgorithm,
  formatValidationMethod,
  regionOf,
} from '../acm-format';
import type { CertificateDetail } from '../acm-types';

const COLUMNS = 3;
const INTEGRATED_SERVICES_URL =
  'https://docs.aws.amazon.com/acm/latest/userguide/acm-services.html';

export function CertificateDetails({ certificate }: { certificate: CertificateDetail }) {
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={COLUMNS}
        items={[
          {
            type: 'group',
            items: [
              { label: 'Identifier', value: certificate.id },
              { label: 'ARN', value: <CopyableValue label="ARN" value={certificate.arn} /> },
              { label: 'Domain name', value: certificate.domainName || EMPTY_VALUE },
              {
                label: 'Subject alternative names',
                value: certificate.alternativeNames.join(', ') || EMPTY_VALUE,
              },
            ],
          },
          {
            type: 'group',
            items: [
              { label: 'Key algorithm', value: formatKeyAlgorithm(certificate.keyAlgorithm) },
              {
                label: 'Signature algorithm',
                value: formatSignatureAlgorithm(certificate.signatureAlgorithm),
              },
              { label: 'Serial number', value: certificate.serialNumber ?? EMPTY_VALUE },
              { label: 'Export option', value: formatExportOption(certificate.exportOption) },
              {
                label: 'Validation method',
                value: formatValidationMethod(certificate.validationMethod),
              },
              {
                label: 'Can be used with',
                value: (
                  <>
                    CloudFront, Elastic Load Balancing, API Gateway{' '}
                    <Link external href={INTEGRATED_SERVICES_URL}>
                      and other integrated services.
                    </Link>
                  </>
                ),
              },
            ],
          },
          {
            type: 'group',
            items: [
              { label: 'Owning account', value: accountOf(certificate.arn) },
              { label: 'Region of issuance', value: regionOf(certificate.arn) },
            ],
          },
        ]}
      />
    </Container>
  );
}
