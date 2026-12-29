import { EMPTY_VALUE } from '../config';
import { resourceHref } from '../services/resource-pages';
import { CopyableValue } from './CopyableValue';
import { RouterLink } from './RouterLink';

/**
 * The ARN of the certificate that a resource uses, with a link to its page in ACM. A server
 * certificate of IAM has no page, so it shows as text.
 */
export function CertificateArn({
  arn,
  label = 'Certificate ARN',
}: {
  arn: string | null;
  /** Name of the value for the copy button. */
  label?: string;
}) {
  if (!arn) return EMPTY_VALUE;
  const href = resourceHref(arn);
  return (
    <CopyableValue label={label} value={arn}>
      {href ? <RouterLink href={href}>{arn}</RouterLink> : undefined}
    </CopyableValue>
  );
}
