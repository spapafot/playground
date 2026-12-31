import type {
  AliasTarget,
  AliasTargetKind,
  DnsRecord,
  HostedZone,
  RecordType,
} from '../route53-types';

/**
 * What an alias record can point to. "stored" is a target that Playground has no list for, such
 * as one that the CLI set: the form shows it and leaves it as it is.
 */
export type AliasEndpoint = 'record' | AliasTargetKind | 'stored';

interface EndpointTexts {
  label: string;
  /** Placeholder of the field that picks the resource. */
  placeholder: string;
  /** Matches the DNS names of these resources. */
  dnsName?: RegExp;
}

/** In the order of the console. */
export const ALIAS_ENDPOINTS: Record<Exclude<AliasEndpoint, 'stored'>, EndpointTexts> = {
  record: {
    label: 'Alias to another record in this hosted zone',
    placeholder: 'Choose record',
  },
  'api-gateway': {
    label: 'Alias to API Gateway API',
    placeholder: 'Choose endpoint',
    dnsName: /\.execute-api\./,
  },
  'cloudfront-distribution': {
    label: 'Alias to CloudFront distribution',
    placeholder: 'Choose distribution',
    dnsName: /\.cloudfront\.net$/,
  },
  'application-load-balancer': {
    label: 'Alias to Application and Classic Load Balancer',
    placeholder: 'Choose load balancer',
  },
  'network-load-balancer': {
    label: 'Alias to Network Load Balancer',
    placeholder: 'Choose load balancer',
  },
  's3-website': {
    label: 'Alias to S3 website endpoint',
    placeholder: 'Choose S3 endpoint',
    dnsName: /^s3-website[.-]/,
  },
  'vpc-endpoint': {
    label: 'Alias to VPC endpoint',
    placeholder: 'Choose VPC endpoint',
    dnsName: /\.vpce\.|^vpce-/,
  },
};

/** Hosted zones of AWS, for us-east-1. In the emulator the DNS names don't tell the kind. */
const ENDPOINT_ZONES: Readonly<Record<string, AliasEndpoint>> = {
  Z35SXDOTRQ7X7K: 'application-load-balancer',
  Z26RNL4JYFTOTI: 'network-load-balancer',
  Z1UJRXOUMOOFQ8: 'api-gateway',
  Z2FDTNDATAQYW2: 'cloudfront-distribution',
};

/** Only addresses have alias targets outside of the zone. */
const ADDRESS_TYPES: readonly RecordType[] = ['A', 'AAAA'];

export function endpointsFor(type: RecordType): Exclude<AliasEndpoint, 'stored'>[] {
  const endpoints = Object.keys(ALIAS_ENDPOINTS) as Exclude<AliasEndpoint, 'stored'>[];
  return ADDRESS_TYPES.includes(type) ? endpoints : ['record'];
}

export function endpointOf(alias: AliasTarget, zone: Pick<HostedZone, 'id'>): AliasEndpoint {
  if (alias.hostedZoneId === zone.id) return 'record';
  const ofZone = ENDPOINT_ZONES[alias.hostedZoneId];
  if (ofZone) return ofZone;
  const known = Object.entries(ALIAS_ENDPOINTS).find(([, { dnsName }]) =>
    dnsName?.test(alias.dnsName),
  );
  return known ? (known[0] as AliasEndpoint) : 'stored';
}

/** The records of the zone that a record of this type and name can point to. */
export function aliasableRecords(
  records: readonly DnsRecord[],
  { type, name }: Pick<DnsRecord, 'type' | 'name'>,
): string[] {
  const names = records
    .filter((record) => record.type === type && record.name.toLowerCase() !== name.toLowerCase())
    .map((record) => record.name);
  return [...new Set(names)];
}
