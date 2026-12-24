import { MISSING_VALUE } from '../../ec2/ec2-format';

export function formatNetworkServices(mirrorsAmazonDns: boolean): string {
  return mirrorsAmazonDns ? 'amazon-dns' : MISSING_VALUE;
}
