import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import { useNavigate } from 'react-router-dom';

import { customizationPaths } from '../customization-paths';

/** The console's "Create" menu, without the reinforcement fine-tuning that the emulator refuses. */
export function CreateModelMenu({ variant }: { variant: 'primary' | 'normal' }) {
  const navigate = useNavigate();
  return (
    <ButtonDropdown
      variant={variant}
      items={[
        { id: customizationPaths.createFineTuningJob, text: 'Supervised fine-tuning job' },
        { id: customizationPaths.createDistillationJob, text: 'Distillation job' },
      ]}
      onItemClick={({ detail }) => navigate(detail.id)}
    >
      Create
    </ButtonDropdown>
  );
}
