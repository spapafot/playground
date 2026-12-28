import Box from '@cloudscape-design/components/box';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { resourceTitle } from '../volumes/volume-format';
import { useSetImageEnabled } from './images-queries';
import type { ImageSummary } from './images-types';

const TEXTS = {
  enable: {
    header: 'Enable AMI',
    failure: 'Failed to enable AMI',
    done: 'Successfully enabled AMI',
    question: 'Are you sure that you want to enable the following AMI?',
    effects: [
      'You can launch new instances from the AMI again.',
      'The AMI stays private. Accounts that could use it before it was disabled do not get their access back: share it with them again.',
    ],
  },
  disable: {
    header: 'Disable AMI',
    failure: 'Failed to disable AMI',
    done: 'Successfully disabled AMI',
    question: 'Are you sure that you want to disable the following AMI?',
    effects: [
      "You can't launch new instances from a disabled AMI. Instances that are already running stay as they are.",
      'Accounts that the AMI is shared with lose their access. A public AMI becomes private.',
      'The AMI and its snapshots stay, and you still pay for the snapshots. Choose Disabled images on the AMIs page to find the AMI and enable it again.',
    ],
  },
} as const;

interface SetAmiEnabledModalProps {
  image: ImageSummary;
  /** False is "Disable AMI". */
  enable: boolean;
  onDismiss: () => void;
}

/** "Disable AMI" and "Enable AMI" of one AMI; mount it only while it is open. */
export function SetAmiEnabledModal({ image, enable, onDismiss }: SetAmiEnabledModalProps) {
  const { notify } = useNotifications();
  const setEnabled = useSetImageEnabled(image.imageId);
  const texts = enable ? TEXTS.enable : TEXTS.disable;

  function save(): void {
    setEnabled.mutate(enable, {
      onSuccess: () => {
        notify({ type: 'success', content: `${texts.done} ${image.imageId}.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header={texts.header}
      saveLabel={texts.header}
      saving={setEnabled.isPending}
      error={dialogFailure(setEnabled.error, `${texts.failure} ${image.imageId}`)}
      onSave={save}
      onDismiss={onDismiss}
    >
      <Box variant="p">{texts.question}</Box>
      <Box variant="p" fontWeight="bold">
        {resourceTitle(image.imageId, image.name)}
      </Box>
      <ul>
        {texts.effects.map((effect) => (
          <li key={effect}>{effect}</li>
        ))}
      </ul>
    </FormModal>
  );
}
