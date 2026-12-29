import { CopyableValue } from '../../components/CopyableValue';
import { RouterLink } from '../../components/RouterLink';
import { resourceHref } from '../resource-pages';

/** The key that encrypts the definition and the data of the executions. */
export function EncryptionValue({ kmsKeyId }: { kmsKeyId: string | null }) {
  if (kmsKeyId === null) return 'AWS owned key';
  const href = resourceHref(kmsKeyId);
  return (
    <CopyableValue label="KMS key" value={kmsKeyId}>
      {href === null ? kmsKeyId : <RouterLink href={href}>{kmsKeyId}</RouterLink>}
    </CopyableValue>
  );
}
