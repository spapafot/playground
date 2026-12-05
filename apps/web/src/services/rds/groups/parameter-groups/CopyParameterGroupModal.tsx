import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { type ParameterGroupKind, rdsPaths } from '../../rds-paths';
import { CopyGroupModal } from '../components/CopyGroupModal';
import { PARAMETER_GROUP_NAME_CONSTRAINT } from '../groups-format';
import { useCopyParameterGroup } from '../groups-queries';

interface CopyParameterGroupModalProps {
  kind: ParameterGroupKind;
  sourceName: string;
  onDismiss: () => void;
}

/** Copies a custom group (the emulator refuses default ones) and opens the copy. */
export function CopyParameterGroupModal({
  kind,
  sourceName,
  onDismiss,
}: CopyParameterGroupModalProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const copyParameterGroup = useCopyParameterGroup();

  return (
    <CopyGroupModal
      resourceLabel="parameter group"
      sourceName={sourceName}
      constraintText={PARAMETER_GROUP_NAME_CONSTRAINT}
      isCopying={copyParameterGroup.isPending}
      onDismiss={onDismiss}
      onCopy={(target) =>
        copyParameterGroup.mutate(
          { kind, sourceName, target },
          {
            onSuccess: (group) => {
              notify({
                type: 'success',
                content: `Successfully copied ${sourceName} to ${group.name}.`,
              });
              onDismiss();
              navigate(rdsPaths.parameterGroup(kind, group.name));
            },
            onError: (error) => reportError(error, `Failed to copy ${sourceName}`),
          },
        )
      }
    />
  );
}
