import {
  alignCidr,
  formatIpv4Cidr,
  isAligned,
  parseIpv4Address,
  parseIpv4Cidr,
} from '../components/cidr';
import { isDescriptionValid } from '../components/DescriptionField';
import { parseIpv6Address } from '../components/ipv6-cidr';
import type { SubnetChoice } from '../endpoints/endpoint-form';
import type {
  ClientVpnIpAddressType,
  ClientVpnSettings,
  ClientVpnTransportProtocol,
  QuickstartSetup,
  StandardSetup,
} from './client-vpn-api';

export const VPN_PORTS = [443, 1194] as const;
export const SESSION_TIMEOUT_HOURS = [8, 10, 12, 24] as const;
export const MAX_BANNER_LENGTH = 1400;
/** Client VPN invokes only functions whose name begins like this. */
export const HANDLER_NAME_PREFIX = 'AWSClientVPN-';
export const CLIENT_CIDR_EXAMPLE = '10.100.0.0/22';

const LARGEST_CLIENT_BLOCK = 12;
const SMALLEST_CLIENT_BLOCK = 22;
/** CloudWatch Logs refuses these characters in the name of a log stream. */
const LOG_STREAM_NAME = /^[^:*]{0,512}$/;

/** The fields of the Modify page, which the standard setup has too. */
export interface SettingsDraft {
  description: string;
  serverCertificateArn: string | null;
  logsConnections: boolean;
  logGroupName: string | null;
  logStreamName: string;
  usesConnectHandler: boolean;
  clientConnectHandlerArn: string | null;
  firstDnsServer: string;
  secondDnsServer: string;
  splitTunnel: boolean;
  vpcId: string | null;
  securityGroupIds: string[];
  vpnPort: number;
  sessionTimeoutHours: number;
  disconnectOnSessionTimeout: boolean;
  showsLoginBanner: boolean;
  loginBanner: string;
  clientRouteEnforcement: boolean;
}

export interface CreateDraft extends SettingsDraft {
  clientCidrBlock: string;
  endpointIpAddressType: ClientVpnIpAddressType;
  trafficIpAddressType: ClientVpnIpAddressType;
  transportProtocol: ClientVpnTransportProtocol;
  usesMutualAuthentication: boolean;
  clientCertificateArn: string | null;
  usesFederatedAuthentication: boolean;
  samlProviderArn: string | null;
  /** The target networks of the quickstart. */
  subnets: SubnetChoice[];
}

export type DraftErrors<Draft> = Partial<Record<keyof Draft, string>>;

export const DEFAULT_CREATE_DRAFT: CreateDraft = {
  description: '',
  serverCertificateArn: null,
  logsConnections: false,
  logGroupName: null,
  logStreamName: '',
  usesConnectHandler: false,
  clientConnectHandlerArn: null,
  firstDnsServer: '',
  secondDnsServer: '',
  splitTunnel: false,
  vpcId: null,
  securityGroupIds: [],
  vpnPort: 443,
  sessionTimeoutHours: 24,
  disconnectOnSessionTimeout: true,
  showsLoginBanner: false,
  loginBanner: '',
  clientRouteEnforcement: false,
  clientCidrBlock: '',
  endpointIpAddressType: 'ipv4',
  trafficIpAddressType: 'ipv4',
  transportProtocol: 'udp',
  usesMutualAuthentication: true,
  clientCertificateArn: null,
  usesFederatedAuthentication: false,
  samlProviderArn: null,
  subnets: [],
};

export function toSettingsDraft(settings: ClientVpnSettings): SettingsDraft {
  const { connectionLog, clientConnectHandlerArn, loginBanner, dnsServers } = settings;
  return {
    description: settings.description,
    serverCertificateArn: settings.serverCertificateArn,
    logsConnections: connectionLog !== null,
    logGroupName: connectionLog?.logGroupName ?? null,
    logStreamName: connectionLog?.logStreamName ?? '',
    usesConnectHandler: clientConnectHandlerArn !== null,
    clientConnectHandlerArn,
    firstDnsServer: dnsServers[0] ?? '',
    secondDnsServer: dnsServers[1] ?? '',
    splitTunnel: settings.splitTunnel,
    vpcId: settings.vpcId,
    securityGroupIds: settings.securityGroupIds,
    vpnPort: settings.vpnPort,
    sessionTimeoutHours: settings.sessionTimeoutHours,
    disconnectOnSessionTimeout: settings.disconnectOnSessionTimeout,
    showsLoginBanner: loginBanner !== null,
    loginBanner: loginBanner ?? '',
    clientRouteEnforcement: settings.clientRouteEnforcement,
  };
}

/** The message for a destination or a client block; EC2 refuses host bits in both. */
export function getCidrError(text: string, example: string): string | undefined {
  const cidr = parseIpv4Cidr(text);
  if (cidr === null) return `Enter an IPv4 CIDR block such as ${example}.`;
  if (isAligned(cidr)) return undefined;
  return `The CIDR block has host bits. Use ${formatIpv4Cidr(alignCidr(cidr))}.`;
}

function getClientCidrError(text: string): string | undefined {
  const prefix = parseIpv4Cidr(text)?.prefix;
  if (prefix !== undefined && (prefix < LARGEST_CLIENT_BLOCK || prefix > SMALLEST_CLIENT_BLOCK)) {
    return 'The size of the client CIDR block must be from /22 to /12.';
  }
  return getCidrError(text, CLIENT_CIDR_EXAMPLE);
}

function getDnsServerError(address: string, takesIpv6: boolean): string | undefined {
  if (address.trim() === '' || parseIpv4Address(address) !== null) return undefined;
  if (!takesIpv6) return 'Enter an IP address such as 10.0.0.2.';
  return parseIpv6Address(address.trim()) === null
    ? 'Enter an IP address such as 10.0.0.2 or 2001:db8::2.'
    : undefined;
}

/** Whether the clients send IPv6 traffic, so their DNS servers can have IPv6 addresses. */
export function hasIpv6Traffic(trafficIpAddressType: string | null): boolean {
  return trafficIpAddressType === 'dual-stack' || trafficIpAddressType === 'ipv6';
}

function getBannerError(banner: string): string | undefined {
  const { length } = banner.trim();
  if (length > 0 && length <= MAX_BANNER_LENGTH) return undefined;
  return `Enter the text of the banner, up to ${MAX_BANNER_LENGTH} characters.`;
}

/** Drops the fields without an error, so an empty object means a valid form. */
function onlyErrors<Draft>(errors: DraftErrors<Draft>): DraftErrors<Draft> {
  return Object.fromEntries(
    Object.entries(errors).filter(([, error]) => error !== undefined),
  ) as DraftErrors<Draft>;
}

export function isValid(errors: object): boolean {
  return Object.keys(errors).length === 0;
}

export function validateSettings(
  draft: SettingsDraft,
  {
    needsSecurityGroup = false,
    takesIpv6 = false,
  }: { needsSecurityGroup?: boolean; takesIpv6?: boolean } = {},
): DraftErrors<SettingsDraft> {
  return onlyErrors<SettingsDraft>({
    description: isDescriptionValid(draft.description) ? undefined : 'Too long',
    serverCertificateArn: draft.serverCertificateArn ? undefined : 'Select a server certificate.',
    logGroupName: draft.logsConnections && !draft.logGroupName ? 'Select a log group.' : undefined,
    logStreamName:
      draft.logsConnections && !LOG_STREAM_NAME.test(draft.logStreamName)
        ? 'Enter up to 512 characters without : and *.'
        : undefined,
    clientConnectHandlerArn:
      draft.usesConnectHandler && !draft.clientConnectHandlerArn ? 'Select a function.' : undefined,
    firstDnsServer: getDnsServerError(draft.firstDnsServer, takesIpv6),
    secondDnsServer: getDnsServerError(draft.secondDnsServer, takesIpv6),
    securityGroupIds:
      needsSecurityGroup && draft.securityGroupIds.length === 0
        ? 'Choose at least one security group.'
        : undefined,
    loginBanner: draft.showsLoginBanner ? getBannerError(draft.loginBanner) : undefined,
  });
}

export function validateStandard(draft: CreateDraft): DraftErrors<CreateDraft> {
  const { usesMutualAuthentication, usesFederatedAuthentication } = draft;
  return onlyErrors<CreateDraft>({
    ...validateSettings(draft, { takesIpv6: hasIpv6Traffic(draft.trafficIpAddressType) }),
    clientCidrBlock: getClientCidrError(draft.clientCidrBlock),
    usesMutualAuthentication:
      usesMutualAuthentication || usesFederatedAuthentication
        ? undefined
        : 'Choose at least one authentication method.',
    clientCertificateArn:
      usesMutualAuthentication && !draft.clientCertificateArn
        ? 'Select a client certificate.'
        : undefined,
    samlProviderArn:
      usesFederatedAuthentication && !draft.samlProviderArn ? 'Select a SAML provider.' : undefined,
  });
}

export function validateQuickstart(draft: CreateDraft): DraftErrors<CreateDraft> {
  return onlyErrors<CreateDraft>({
    clientCidrBlock: getClientCidrError(draft.clientCidrBlock),
    serverCertificateArn: draft.serverCertificateArn ? undefined : 'Select a server certificate.',
    vpcId: draft.vpcId ? undefined : 'Select a VPC.',
    subnets: draft.subnets.length > 0 ? undefined : 'Choose at least one subnet.',
  });
}

/** Call it with a valid draft. */
export function toSettings(draft: SettingsDraft): ClientVpnSettings {
  return {
    description: draft.description.trim(),
    serverCertificateArn: draft.serverCertificateArn ?? '',
    connectionLog:
      draft.logsConnections && draft.logGroupName
        ? { logGroupName: draft.logGroupName, logStreamName: draft.logStreamName.trim() || null }
        : null,
    clientConnectHandlerArn: draft.usesConnectHandler ? draft.clientConnectHandlerArn : null,
    dnsServers: [draft.firstDnsServer, draft.secondDnsServer]
      .map((address) => address.trim())
      .filter((address) => address !== ''),
    splitTunnel: draft.splitTunnel,
    vpcId: draft.vpcId,
    securityGroupIds: draft.securityGroupIds,
    vpnPort: draft.vpnPort,
    sessionTimeoutHours: draft.sessionTimeoutHours,
    disconnectOnSessionTimeout: draft.disconnectOnSessionTimeout,
    loginBanner: draft.showsLoginBanner ? draft.loginBanner.trim() : null,
    clientRouteEnforcement: draft.clientRouteEnforcement,
  };
}

/** Call it with a valid draft. */
export function toStandardSetup(draft: CreateDraft): StandardSetup {
  return {
    ...toSettings(draft),
    setup: 'standard',
    clientCidrBlock: draft.clientCidrBlock.trim(),
    endpointIpAddressType: draft.endpointIpAddressType,
    trafficIpAddressType: draft.trafficIpAddressType,
    transportProtocol: draft.transportProtocol,
    clientCertificateArn: draft.usesMutualAuthentication ? draft.clientCertificateArn : null,
    samlProviderArn: draft.usesFederatedAuthentication ? draft.samlProviderArn : null,
  };
}

/** Call it with a valid draft. */
export function toQuickstartSetup(draft: CreateDraft): QuickstartSetup {
  return {
    setup: 'quickstart',
    clientCidrBlock: draft.clientCidrBlock.trim(),
    vpcId: draft.vpcId ?? '',
    subnetIds: draft.subnets.map(({ subnetId }) => subnetId),
    serverCertificateArn: draft.serverCertificateArn ?? '',
  };
}
