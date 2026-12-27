import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import type { ParameterGroupKind } from '../../rds-paths';
import { useResetParameters } from '../groups-queries';

interface ResetParametersModalProps {
  kind: ParameterGroupKind;
  groupName: string;
  /** The parameters to reset; empty resets every parameter of the group. */
  parameterNames: readonly string[];
  onDismiss: () => void;
  onReset?: () => void;
}

/** "Reset parameters" and "Reset parameter group" (built without a capture). */
export function ResetParametersModal({
  kind,
  groupName,
  parameterNames,
  onDismiss,
  onReset,
}: ResetParametersModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const resetParameters = useResetParameters();
  const resetsAll = parameterNames.length === 0;

  function confirmReset(): void {
    resetParameters.mutate(
      { kind, name: groupName, parameterNames: [...parameterNames] },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: resetsAll
              ? `Successfully reset all parameters in ${groupName}.`
              : `Successfully reset ${parameterNames.length} parameters in ${groupName}.`,
          });
          onReset?.();
        },
        onError: (error) => reportError(error, `Failed to reset ${groupName}`),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <Modal
      visible
      header={resetsAll ? 'Reset parameter group' : 'Reset parameters'}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={resetParameters.isPending} onClick={confirmReset}>
                Reset
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      {resetsAll ? (
        <Box variant="p">All parameters in {groupName} are reset to their default values.</Box>
      ) : (
        <SpaceBetween size="s">
          <Box variant="p">These parameters in {groupName} are reset to their default values:</Box>
          <ul>
            {parameterNames.map((parameterName) => (
              <li key={parameterName}>
                <Box variant="code">{parameterName}</Box>
              </li>
            ))}
          </ul>
        </SpaceBetween>
      )}
    </Modal>
  );
}
