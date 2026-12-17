import { EMPTY_VALUE } from '../../../config';
import { SettingsContainer } from '../components/SettingsContainer';
import { lambdaPaths } from '../lambda-paths';
import type { FunctionDetail } from '../lambda-types';

function ResourceIds({ ids }: { ids: string[] }) {
  return ids.length === 0 ? (
    EMPTY_VALUE
  ) : (
    <>
      {ids.map((id) => (
        <div key={id}>{id}</div>
      ))}
    </>
  );
}

/** Configuration > VPC. */
export function VpcSection({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { vpc } = functionDetail;
  return (
    <SettingsContainer
      title="VPC"
      editHref={lambdaPaths.editVpc(functionDetail.functionName)}
      description={
        vpc ? undefined : "This function isn't connected to a VPC. Choose Edit to connect it."
      }
      items={[
        { label: 'VPC', value: vpc?.vpcId ?? EMPTY_VALUE },
        { label: 'Subnets', value: <ResourceIds ids={vpc?.subnetIds ?? []} /> },
        { label: 'Security groups', value: <ResourceIds ids={vpc?.securityGroupIds ?? []} /> },
      ]}
    />
  );
}
