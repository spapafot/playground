import FormField from '@cloudscape-design/components/form-field';

import { LookupSelect } from '../components/LookupSelect';
import type { TransitGatewayAttachmentSummary } from '../transit-gateway-attachments/attachments-api';
import { useTransitGatewayAttachments } from '../transit-gateway-attachments/attachments-queries';
import { formatIdWithName } from '../vpc-format';

const CONTROL_ID = 'transit-gateway-attachment';

interface AttachmentFieldProps {
  transitGatewayId: string | null;
  attachmentId: string | null;
  showErrors: boolean;
  onChange: (attachmentId: string) => void;
  /** Leaves attachments out that the action cannot take. */
  isOffered?: (attachment: TransitGatewayAttachmentSummary) => boolean;
  empty?: string;
}

/** The picker of an available attachment of one transit gateway. */
export function AttachmentField({
  transitGatewayId,
  attachmentId,
  showErrors,
  onChange,
  isOffered = () => true,
  empty,
}: AttachmentFieldProps) {
  const attachments = useTransitGatewayAttachments();
  return (
    <FormField
      label="Choose attachment"
      controlId={CONTROL_ID}
      errorText={showErrors && !attachmentId ? 'Select an attachment.' : undefined}
    >
      <LookupSelect
        controlId={CONTROL_ID}
        lookup={attachments}
        options={(attachments.data ?? [])
          .filter(
            (attachment) =>
              attachment.transitGatewayId === transitGatewayId &&
              attachment.state === 'available' &&
              isOffered(attachment),
          )
          .map(({ attachmentId: id, name, resourceId }) => ({
            value: id,
            label: formatIdWithName(id, name),
            description: resourceId ?? undefined,
          }))}
        selectedValue={attachmentId}
        onChange={onChange}
        resourceLabel="attachments"
        placeholder="Select an attachment"
        empty={empty}
      />
    </FormField>
  );
}
