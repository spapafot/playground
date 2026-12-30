import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import type { HostedZone, HostedZoneTier } from '../route53-types';
import { useChangeTier } from '../zone-features-queries';

interface TierTexts {
  header: string;
  saveLabel: string;
  done: string;
  paragraphs: string[];
}

const TEXTS: Record<HostedZoneTier, TierTexts> = {
  ADVANCED: {
    header: 'Upgrade to advanced',
    saveLabel: 'Upgrade to advanced',
    done: 'is now an advanced hosted zone',
    paragraphs: [
      'The advanced tier adds the deletion checks for records and delegations and a change ' +
        'history of 365 days. The change history is on as soon as the hosted zone is upgraded.',
      'A private hosted zone can use public DNS fallback too.',
    ],
  },
  STANDARD: {
    header: 'Change to standard tier',
    saveLabel: 'Change to standard tier',
    done: 'is now a standard hosted zone',
    paragraphs: [
      'The change history of the hosted zone is lost. It starts empty when you upgrade again.',
      'Turn off all deletion checks and public DNS fallback first. Route 53 refuses the change ' +
        'while one of them is on.',
    ],
  },
};

interface ChangeTierModalProps {
  zone: Pick<HostedZone, 'id' | 'name'>;
  tier: HostedZoneTier;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open, with the zone in a state of its own. */
export function ChangeTierModal({ zone, tier, onDismiss }: ChangeTierModalProps) {
  const { notify } = useNotifications();
  const changeTier = useChangeTier(zone.id);
  const texts = TEXTS[tier];

  function save(): void {
    changeTier.mutate(tier, {
      onSuccess: () => {
        notify({ type: 'success', content: `${zone.name} ${texts.done}.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header={texts.header}
      saveLabel={texts.saveLabel}
      saving={changeTier.isPending}
      error={dialogFailure(changeTier.error, 'Failed to change the tier')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="s">
        <Box>
          Change the tier of <b>{zone.name}</b>?
        </Box>
        {texts.paragraphs.map((paragraph) => (
          <Box key={paragraph}>{paragraph}</Box>
        ))}
      </SpaceBetween>
    </FormModal>
  );
}
