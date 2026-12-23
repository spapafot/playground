import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { AttachmentField } from './AttachmentField';

export interface TargetDraft {
  isBlackhole: boolean;
  attachmentId: string | null;
}

export const NEW_TARGET: TargetDraft = { isBlackhole: false, attachmentId: null };

/** Whether an active route still misses its attachment. */
export function isTargetMissing({ isBlackhole, attachmentId }: TargetDraft): boolean {
  return !isBlackhole && !attachmentId;
}

/** The attachment, or null to drop the traffic. Check isTargetMissing first. */
export function toTarget({ isBlackhole, attachmentId }: TargetDraft): string | null {
  return isBlackhole ? null : attachmentId;
}

interface TargetFieldsProps {
  transitGatewayId: string | null;
  draft: TargetDraft;
  showErrors: boolean;
  onChange: (draft: TargetDraft) => void;
}

/** Where a static route or a prefix list reference sends its traffic. */
export function TargetFields({ transitGatewayId, draft, showErrors, onChange }: TargetFieldsProps) {
  const { isBlackhole, attachmentId } = draft;
  return (
    <SpaceBetween size="l">
      <FormField label="Type">
        <RadioGroup
          value={isBlackhole ? 'blackhole' : 'active'}
          items={[
            { value: 'active', label: 'Active', description: 'Send the traffic to an attachment.' },
            { value: 'blackhole', label: 'Blackhole', description: 'Drop the traffic.' },
          ]}
          onChange={({ detail }) =>
            onChange({ ...draft, isBlackhole: detail.value === 'blackhole' })
          }
        />
      </FormField>
      {!isBlackhole && (
        <AttachmentField
          transitGatewayId={transitGatewayId}
          attachmentId={attachmentId}
          showErrors={showErrors}
          onChange={(changedId) => onChange({ ...draft, attachmentId: changedId })}
        />
      )}
    </SpaceBetween>
  );
}
