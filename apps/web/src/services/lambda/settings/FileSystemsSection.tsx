import { useState } from 'react';

import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { SettingsContainer } from '../components/SettingsContainer';
import { isPythonRuntime, isS3FilesAccessPoint } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { useUpdateConfiguration } from '../lambda-queries';
import type { FunctionDetail, FunctionFileSystem } from '../lambda-types';

/** Configuration > File systems: one access point, which the function sees as a folder. */
export function FileSystemsSection({
  functionDetail,
  readOnly = false,
}: {
  functionDetail: FunctionDetail;
  readOnly?: boolean;
}) {
  const { functionName } = functionDetail;
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateConfiguration = useUpdateConfiguration(functionName);
  // The file system that the dialog was opened for, so that another one is not removed instead
  const [removing, setRemoving] = useState<FunctionFileSystem[] | null>(null);
  const fileSystem = functionDetail.fileSystems[0];

  function remove(fileSystems: FunctionFileSystem[]): void {
    updateConfiguration.mutate(
      { fileSystem: null, loaded: { fileSystems } },
      {
        onSuccess: () =>
          notify({ type: 'success', content: 'The file system was successfully removed.' }),
        onError: (error) => reportError(error, 'Failed to remove the file system'),
        onSettled: () => setRemoving(null),
      },
    );
  }

  return (
    <>
      <SettingsContainer
        title="File system"
        description={
          isPythonRuntime(functionDetail.runtime)
            ? 'Connect an Amazon EFS file system, which keeps its files between invocations.'
            : 'Connect an Amazon EFS file system. The emulator mounts it for Python functions only.'
        }
        columns={2}
        editHref={readOnly ? undefined : lambdaPaths.editFileSystem(functionName)}
        editLabel={fileSystem ? 'Edit' : 'Add file system'}
        onRemove={
          fileSystem && !readOnly ? () => setRemoving(functionDetail.fileSystems) : undefined
        }
        items={[
          {
            label: isS3FilesAccessPoint(fileSystem?.arn)
              ? 'S3 Files access point'
              : 'EFS access point',
            value: fileSystem?.arn ?? EMPTY_VALUE,
          },
          { label: 'Local mount path', value: fileSystem?.localMountPath ?? EMPTY_VALUE },
        ]}
      />
      {removing && (
        <ConfirmModal
          title="Remove file system"
          confirmLabel="Remove"
          loading={updateConfiguration.isPending}
          onConfirm={() => remove(removing)}
          onDismiss={() => setRemoving(null)}
        >
          {functionName} can no longer reach the file system. The files in it stay.
        </ConfirmModal>
      )}
    </>
  );
}
