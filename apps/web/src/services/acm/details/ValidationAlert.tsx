import Alert from '@cloudscape-design/components/alert';

import { formatFailureReason } from '../acm-format';
import type { CertificateDetail } from '../acm-types';

/** What a request waits for, or why ACM turned it down. Nothing for every other certificate. */
export function ValidationAlert({ certificate }: { certificate: CertificateDetail }) {
  if (certificate.status === 'FAILED') {
    return (
      <Alert type="error" header="The certificate request failed">
        {formatFailureReason(certificate.failureReason)}
      </Alert>
    );
  }
  if (certificate.status !== 'PENDING_VALIDATION') return null;
  // A request from the AWS CLI can ask for another validation, or for a private certificate
  if (certificate.validationMethod !== 'DNS' || certificate.type === 'PRIVATE') {
    return (
      <Alert type="info" header="This certificate stays pending">
        The emulator completes only the DNS validation of public certificates. Delete this one and
        request it with DNS validation, or import a self-signed certificate.
      </Alert>
    );
  }
  return (
    <Alert type="info" header="This certificate waits for its CNAME records">
      The emulator issues it a few seconds after every record under &quot;Domain validation&quot; is
      in a public hosted zone of its own Route 53. The domain also has to be registered in the
      emulator&apos;s Route 53 Domains, unless it is a name that nobody can own, such as
      example.com. Playground has no pages for Route 53, so use the AWS CLI. Without the records,
      the request ends after 72 hours.
    </Alert>
  );
}
