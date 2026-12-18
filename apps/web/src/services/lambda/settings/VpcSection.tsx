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
export function VpcSection({
  functionDetail,
  readOnly = false,
}: {
  functionDetail: FunctionDetail;
  readOnly?: boolean;
}) {
  const { vpc } = functionDetail;
  const notConnected = readOnly
    ? "This version isn't connected to a VPC."
    : "This function isn't connected to a VPC. Choose Edit to connect it.";
  return (
    <SettingsContainer
      title="VPC"
      editHref={readOnly ? undefined : lambdaPaths.editVpc(functionDetail.functionName)}
      description={vpc ? undefined : notConnected}
      items={[
        { label: 'VPC', value: vpc?.vpcId ?? EMPTY_VALUE },
        { label: 'Subnets', value: <ResourceIds ids={vpc?.subnetIds ?? []} /> },
        { label: 'Security groups', value: <ResourceIds ids={vpc?.securityGroupIds ?? []} /> },
      ]}
    />
  );
}
