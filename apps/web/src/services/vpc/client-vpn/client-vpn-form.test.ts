import { describe, expect, it } from 'vitest';

import type { ClientVpnSettings } from './client-vpn-api';
import {
  type CreateDraft,
  DEFAULT_CREATE_DRAFT,
  getCidrError,
  isValid,
  toQuickstartSetup,
  toSettings,
  toSettingsDraft,
  toStandardSetup,
  validateQuickstart,
  validateSettings,
  validateStandard,
} from './client-vpn-form';

const CERTIFICATE_ARN = 'arn:aws:acm:us-east-1:000000000000:certificate/server';

function draft(changes: Partial<CreateDraft> = {}): CreateDraft {
  return {
    ...DEFAULT_CREATE_DRAFT,
    clientCidrBlock: '10.100.0.0/22',
    serverCertificateArn: CERTIFICATE_ARN,
    clientCertificateArn: CERTIFICATE_ARN,
    ...changes,
  };
}

describe('getCidrError', () => {
  it('should name the block without the host bits', () => {
    expect(getCidrError('10.0.0.5/16', '10.0.0.0/16')).toBe(
      'The CIDR block has host bits. Use 10.0.0.0/16.',
    );
  });

  it.each(['', '10.0.0.0', '::/0', '10.0.0.300/16'])('should refuse "%s"', (text) => {
    expect(getCidrError(text, '10.0.0.0/16')).toBe('Enter an IPv4 CIDR block such as 10.0.0.0/16.');
  });
});

describe('validateStandard', () => {
  it('should accept the defaults with a client block and certificates', () => {
    expect(validateStandard(draft())).toEqual({});
  });

  it.each<[Partial<CreateDraft>, keyof CreateDraft, string]>([
    [
      { clientCidrBlock: '10.0.0.0/23' },
      'clientCidrBlock',
      'The size of the client CIDR block must be from /22 to /12.',
    ],
    [
      { clientCidrBlock: '10.0.0.0/11' },
      'clientCidrBlock',
      'The size of the client CIDR block must be from /22 to /12.',
    ],
    [{ serverCertificateArn: null }, 'serverCertificateArn', 'Select a server certificate.'],
    [{ clientCertificateArn: null }, 'clientCertificateArn', 'Select a client certificate.'],
    [
      { usesMutualAuthentication: false },
      'usesMutualAuthentication',
      'Choose at least one authentication method.',
    ],
    [{ usesFederatedAuthentication: true }, 'samlProviderArn', 'Select a SAML provider.'],
    [{ logsConnections: true }, 'logGroupName', 'Select a log group.'],
    [
      { logsConnections: true, logGroupName: '/vpn', logStreamName: 'a:b' },
      'logStreamName',
      'Enter up to 512 characters without : and *.',
    ],
    [{ usesConnectHandler: true }, 'clientConnectHandlerArn', 'Select a function.'],
    [{ secondDnsServer: 'dns' }, 'secondDnsServer', 'Enter an IP address such as 10.0.0.2.'],
    [
      { showsLoginBanner: true, loginBanner: 'x'.repeat(1401) },
      'loginBanner',
      'Enter the text of the banner, up to 1400 characters.',
    ],
  ])('should refuse %j', (changes, field, message) => {
    expect(validateStandard(draft(changes))).toEqual({ [field]: message });
  });
});

describe('validateSettings', () => {
  it('should ask for a security group only when the endpoint needs one', () => {
    expect(isValid(validateSettings(draft()))).toBe(true);
    expect(validateSettings(draft(), { needsSecurityGroup: true })).toEqual({
      securityGroupIds: 'Choose at least one security group.',
    });
  });

  it('should take an IPv6 DNS server only for clients with IPv6 traffic', () => {
    const settings = draft({ firstDnsServer: '2001:db8::2', secondDnsServer: '10.0.0.2' });

    expect(validateSettings(settings, { takesIpv6: true })).toEqual({});
    expect(validateSettings(settings)).toEqual({
      firstDnsServer: 'Enter an IP address such as 10.0.0.2.',
    });
  });
});

describe('validateQuickstart', () => {
  it('should ask for a VPC and a subnet', () => {
    expect(validateQuickstart(draft())).toEqual({
      vpcId: 'Select a VPC.',
      subnets: 'Choose at least one subnet.',
    });
  });
});

describe('the requests', () => {
  const SETTINGS: ClientVpnSettings = {
    description: 'Remote staff',
    serverCertificateArn: CERTIFICATE_ARN,
    connectionLog: { logGroupName: '/vpn', logStreamName: null },
    clientConnectHandlerArn: null,
    dnsServers: ['10.0.0.2'],
    splitTunnel: true,
    vpcId: 'vpc-0aaa',
    securityGroupIds: ['sg-0aaa'],
    vpnPort: 1194,
    sessionTimeoutHours: 8,
    disconnectOnSessionTimeout: false,
    loginBanner: 'Staff only',
    clientRouteEnforcement: true,
  };

  it('should keep the settings of an endpoint that nobody changed', () => {
    expect(toSettings(toSettingsDraft(SETTINGS))).toEqual(SETTINGS);
  });

  it('should leave out what is switched off again', () => {
    const settings = toSettings({
      ...toSettingsDraft(SETTINGS),
      logsConnections: false,
      showsLoginBanner: false,
    });

    expect(settings).toMatchObject({ connectionLog: null, loginBanner: null });
  });

  it('should send only the chosen authentication methods', () => {
    const setup = toStandardSetup(
      draft({
        usesMutualAuthentication: false,
        usesFederatedAuthentication: true,
        samlProviderArn: 'arn:saml',
      }),
    );

    expect(setup).toMatchObject({ clientCertificateArn: null, samlProviderArn: 'arn:saml' });
  });

  it('should send the subnets of the quickstart', () => {
    const setup = toQuickstartSetup(
      draft({ vpcId: 'vpc-0aaa', subnets: [{ subnetId: 'subnet-0aaa', ipv4Address: '' }] }),
    );

    expect(setup).toEqual({
      setup: 'quickstart',
      clientCidrBlock: '10.100.0.0/22',
      vpcId: 'vpc-0aaa',
      subnetIds: ['subnet-0aaa'],
      serverCertificateArn: CERTIFICATE_ARN,
    });
  });
});
