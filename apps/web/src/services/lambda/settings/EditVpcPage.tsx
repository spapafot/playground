import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { InfoLink } from '../../../components/InfoLink';
import { changedFields } from '../../../utils/changed-fields';
import { EditFunctionForm } from '../components/EditFunctionForm';
import { FunctionFormPage } from '../components/FunctionFormPage';
import { lambdaPaths } from '../lambda-paths';
import { lambdaQueryKeys, useUpdateConfiguration } from '../lambda-queries';
import type { FunctionDetail, UpdateConfigurationInput } from '../lambda-types';
import {
  isVpcSelectionValid,
  toVpcInput,
  toVpcSelection,
  validateVpcSelection,
} from './vpc-selection';
import { VpcFields } from './VpcFields';

function VpcForm({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { functionName } = functionDetail;
  const mutation = useUpdateConfiguration(functionName);
  const {
    state: { vpc: loadedVpc },
    hasChanged,
    reloadAfter,
  } = useLoadedState(lambdaQueryKeys.function(functionName), functionDetail);
  const [selection, setSelection] = useState(toVpcSelection(loadedVpc));
  const [isSubmitted, setIsSubmitted] = useState(false);

  function getInput(): UpdateConfigurationInput | undefined {
    setIsSubmitted(true);
    if (!isVpcSelectionValid(selection)) return undefined;
    const { vpc } = changedFields(
      { vpc: toVpcInput(toVpcSelection(loadedVpc)) },
      { vpc: toVpcInput(selection) },
    );
    return vpc === undefined ? {} : { vpc, loaded: { vpc: loadedVpc } };
  }

  return (
    <EditFunctionForm
      functionName={functionName}
      title="Edit VPC"
      backPath={lambdaPaths.function(functionName, 'configure', 'vpc')}
      mutation={mutation}
      getInput={getInput}
      reloadAfter={reloadAfter}
      notice={
        hasChanged && (
          <ChangedElsewhereAlert setting="The VPC settings of the function">
            {loadedVpc
              ? `It now uses ${[loadedVpc.vpcId, ...loadedVpc.subnetIds, ...loadedVpc.securityGroupIds].join(', ')}.`
              : 'It is not connected to a VPC now.'}{' '}
            Saving again replaces that with your choice.
          </ChangedElsewhereAlert>
        )
      }
    >
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="VPC" />}>
            VPC
          </Header>
        }
      >
        <SpaceBetween size="l">
          <VpcFields
            value={selection}
            errors={isSubmitted ? validateVpcSelection(selection) : {}}
            onChange={setSelection}
          />
          <Box variant="p">
            To connect to a VPC, your execution role must have permissions to create network
            interfaces, for example from the policy AWSLambdaVPCAccessExecutionRole.
          </Box>
        </SpaceBetween>
      </Container>
    </EditFunctionForm>
  );
}

export function EditVpcPage() {
  return (
    <FunctionFormPage>
      {(functionDetail) => <VpcForm functionDetail={functionDetail} />}
    </FunctionFormPage>
  );
}
