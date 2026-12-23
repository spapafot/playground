import { useVpc } from '../vpcs/vpcs-queries';

/** Whether an attachment would get IPv6 support while its VPC has no IPv6 block. */
export function useMissingIpv6Block(vpcId: string | null, addsIpv6Support: boolean): boolean {
  const vpc = useVpc(vpcId ?? '');
  return addsIpv6Support && vpc.data?.ipv6CidrBlocks.length === 0;
}
