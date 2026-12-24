import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { CreateResourceForm } from '../components/CreateResourceForm';
import { VpcField } from '../components/VpcField';
import { encryptionControlPaths, VPC_SEARCH_PARAMS } from '../vpc-paths';
import { useCreateEncryptionControl, useEncryptionControls } from './encryption-controls-queries';

export function CreateEncryptionControlPage() {
  const [searchParams] = useSearchParams();
  const [vpcId, setVpcId] = useState(searchParams.get(VPC_SEARCH_PARAMS.vpcId));
  const controls = useEncryptionControls();
  const isTaken = controls.data?.some((control) => control.vpcId === vpcId) ?? false;

  function vpcError(showErrors: boolean): string | undefined {
    if (vpcId) return isTaken ? 'This VPC already has an encryption control.' : undefined;
    return showErrors ? 'Select a VPC.' : undefined;
  }

  return (
    <CreateResourceForm
      resourceType="encryption control"
      description="An encryption control shows which resources in a VPC send unencrypted traffic. It starts in Monitor mode. Modify it to enforce encryption."
      paths={encryptionControlPaths}
      namePlaceholder="my-encryption-control-01"
      creation={useCreateEncryptionControl()}
      toSettings={() => (vpcId && !isTaken ? { vpcId } : null)}
      getId={(control) => control.encryptionControlId}
    >
      {(showErrors) => (
        <VpcField
          controlId="encryption-control-vpc"
          description="The VPC to control. A VPC has one encryption control at most."
          vpcId={vpcId}
          errorText={vpcError(showErrors)}
          onChange={setVpcId}
        />
      )}
    </CreateResourceForm>
  );
}
