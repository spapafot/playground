import { JsonBlock } from '../../../components/JsonBlock';
import { formatPolicyDocument } from '../iam-format';

interface PolicyDocumentViewProps {
  document: string;
  /** Names the block for assistive technology, for example "Trust policy". */
  label: string;
  showCopyButton?: boolean;
}

/** Read-only policy JSON, pretty-printed with the console's 4-space indent. */
export function PolicyDocumentView({
  document,
  label,
  showCopyButton = false,
}: PolicyDocumentViewProps) {
  return (
    <JsonBlock
      text={formatPolicyDocument(document)}
      label={label}
      showCopyButton={showCopyButton}
    />
  );
}
