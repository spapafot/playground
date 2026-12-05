import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { rdsPaths } from '../../rds-paths';
import { CopyGroupModal } from '../components/CopyGroupModal';
import { OPTION_GROUP_NAME_CONSTRAINT } from '../groups-format';
import { useCopyOptionGroup } from '../groups-queries';

interface CopyOptionGroupModalProps {
  sourceName: string;
  onDismiss: () => void;
}

/** Copies any option group, a default one too, and opens the copy. */
export function CopyOptionGroupModal({ sourceName, onDismiss }: CopyOptionGroupModalProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const copyOptionGroup = useCopyOptionGroup();

  return (
    <CopyGroupModal
      resourceLabel="option group"
      sourceName={sourceName}
      constraintText={OPTION_GROUP_NAME_CONSTRAINT}
      isCopying={copyOptionGroup.isPending}
      onDismiss={onDismiss}
      onCopy={(target) =>
        copyOptionGroup.mutate(
          { sourceName, target },
          {
            onSuccess: (group) => {
              notify({
                type: 'success',
                content: `Successfully copied ${sourceName} to ${group.name}.`,
              });
              onDismiss();
              navigate(rdsPaths.optionGroup(group.name));
            },
            onError: (error) => reportError(error, `Failed to copy ${sourceName}`),
          },
        )
      }
    />
  );
}
