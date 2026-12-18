import { RouterLink } from '../../../components/RouterLink';
import { lambdaPaths } from '../lambda-paths';

/** "Internet", or the VPC egress network connector, which its page opens by ARN. */
export function NetworkValue({ arn }: { arn: string | null }) {
  if (!arn) return <>Internet</>;
  const connectorId = arn.split(':').pop() ?? arn;
  return <RouterLink href={lambdaPaths.networkConnector(arn)}>{connectorId}</RouterLink>;
}
