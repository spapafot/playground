import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { EditFunctionForm } from '../components/EditFunctionForm';
import { FunctionFormPage } from '../components/FunctionFormPage';
import { isPythonRuntime } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { useUpdateConfiguration } from '../lambda-queries';
import type { FunctionDetail, UpdateConfigurationInput } from '../lambda-types';

const ACCESS_POINT_PATTERN = /^arn:[^:]+:elasticfilesystem:.+:access-point\/fsap-[0-9a-f]+$/;
const MOUNT_PATH_PATTERN = /^\/mnt\/[A-Za-z0-9-_.]+$/;

function FileSystemForm({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { functionName, vpc } = functionDetail;
  const mutation = useUpdateConfiguration(functionName);
  const current = functionDetail.fileSystems[0];
  const [arn, setArn] = useState(current?.arn ?? '');
  const [localMountPath, setLocalMountPath] = useState(current?.localMountPath ?? '');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const isArnValid = ACCESS_POINT_PATTERN.test(arn);
  const isPathValid = MOUNT_PATH_PATTERN.test(localMountPath);

  function getInput(): UpdateConfigurationInput | undefined {
    setIsSubmitted(true);
    return isArnValid && isPathValid ? { fileSystem: { arn, localMountPath } } : undefined;
  }

  return (
    <EditFunctionForm
      functionName={functionName}
      title={current ? 'Edit file system' : 'Add file system'}
      backPath={lambdaPaths.function(functionName, 'configure', 'fileSystems')}
      mutation={mutation}
      getInput={getInput}
    >
      {!vpc && (
        <Alert type="warning" header="The function isn't connected to a VPC">
          To use an EFS file system, first connect the function to a VPC where the file system has a
          mount target.{' '}
          <RouterLink href={lambdaPaths.editVpc(functionName)}>Edit the VPC settings</RouterLink>.
        </Alert>
      )}
      {!isPythonRuntime(functionDetail.runtime) && (
        <Alert type="info">
          The emulator mounts file systems for Python functions only. A Node.js function keeps the
          setting but finds no files under the mount path.
        </Alert>
      )}
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="File system" />}>
            File system
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField
            label="Access point"
            description="The ARN of an Amazon EFS access point."
            errorText={
              isSubmitted && !isArnValid ? 'Enter the ARN of an EFS access point.' : undefined
            }
          >
            <Input
              value={arn}
              ariaLabel="Access point"
              onChange={({ detail }) => setArn(detail.value.trim())}
            />
          </FormField>
          <FormField
            label="Local mount path"
            description="Only absolute paths are supported. The path must start with /mnt/."
            errorText={
              isSubmitted && !isPathValid
                ? 'Enter a path such as /mnt/data, with letters, numbers, hyphens, underscores and periods.'
                : undefined
            }
          >
            <Input
              value={localMountPath}
              ariaLabel="Local mount path"
              placeholder="/mnt/data"
              onChange={({ detail }) => setLocalMountPath(detail.value.trim())}
            />
          </FormField>
        </SpaceBetween>
      </Container>
    </EditFunctionForm>
  );
}

export function EditFileSystemPage() {
  return (
    <FunctionFormPage>
      {(functionDetail) => <FileSystemForm functionDetail={functionDetail} />}
    </FunctionFormPage>
  );
}
