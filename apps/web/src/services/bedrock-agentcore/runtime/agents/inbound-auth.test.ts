import { describe, expect, it } from 'vitest';

import { JWT } from '../runtime-test-data';
import {
  countTokenLimits,
  gatewayArn,
  type GatewayKind,
  inboundAuthValues,
  NEW_CLAIM,
  NO_INBOUND_AUTH_ERRORS,
  toAuthorizerInput,
  validateInboundAuth,
} from './inbound-auth';

const NEW_TOKENS = {
  ...inboundAuthValues(null),
  type: 'CUSTOM_JWT' as const,
  discoveryUrl: JWT.discoveryUrl,
};

describe('inbound-auth', () => {
  it('should give back a stored authorizer as it is', () => {
    // Arrange
    const stored = {
      ...JWT,
      allowedGateways: [gatewayArn('lc-gw'), 'lc-identity'],
      customClaims: [
        {
          name: 'groups',
          valueType: 'STRING_ARRAY',
          operator: 'CONTAINS_ANY',
          values: ['a,b', 'c'],
        },
      ],
      advertisedScopeMapping: { read: 'orders/read' },
    };

    // Act
    const values = inboundAuthValues(stored);

    // Assert
    expect(values.allowedGateways?.map(({ kind }) => kind)).toEqual(['ARN', 'WORKLOAD_IDENTITY']);
    expect(toAuthorizerInput(values)).toEqual({ type: 'CUSTOM_JWT', ...stored });
    expect(validateInboundAuth(values)).toEqual({
      ...NO_INBOUND_AUTH_ERRORS,
      claimNames: [null],
      claimValues: [null],
    });
  });

  it('should start a new agent with one client to enter', () => {
    expect(NEW_TOKENS.allowedClients).toEqual(['']);
    expect(countTokenLimits(NEW_TOKENS)).toBe(1);
    expect(validateInboundAuth(NEW_TOKENS).lists.allowedClients).toBe('Enter a client.');
  });

  it('should leave out empty entries and what is switched off', () => {
    const values = { ...NEW_TOKENS, allowedClients: [' app ', ''], allowedScopes: null };
    expect(toAuthorizerInput(values)).toMatchObject({ allowedClients: ['app'], allowedScopes: [] });
  });

  it('should split the values of a claim only when it is compared with several', () => {
    // Arrange
    const claim = { ...NEW_CLAIM, name: 'team', valueText: 'a, b' };
    const customClaims = [
      claim,
      { ...claim, valueType: 'STRING_ARRAY', operator: 'CONTAINS_ANY' },
      { ...claim, name: 'my team', valueText: ' ' },
    ];

    // Act
    const values = { ...NEW_TOKENS, customClaims };
    const input = toAuthorizerInput(values);

    // Assert
    expect(input).toMatchObject({
      customClaims: [{ values: ['a, b'] }, { values: ['a', 'b'] }, { values: [] }],
    });
    expect(validateInboundAuth(values).claimNames[2]).toMatch(/without spaces/);
    expect(validateInboundAuth(values).claimValues).toEqual([null, null, 'Enter a value.']);
  });

  it('should read the values of a stored claim again when only its operator changes', () => {
    // Arrange
    const claim = { name: 'team', valueType: 'STRING_ARRAY' };
    const several = { ...claim, operator: 'CONTAINS_ANY', values: ['a', 'b, c'] };
    const single = { ...claim, operator: 'CONTAINS', values: ['a, b'] };
    const opened = inboundAuthValues({ ...JWT, customClaims: [several, single] });
    const [first, second] = opened.customClaims ?? [];

    // Act
    const customClaims = [
      { ...first!, operator: 'CONTAINS' },
      { ...second!, operator: 'CONTAINS_ANY' },
    ];

    // Assert
    expect(toAuthorizerInput(opened)).toMatchObject({ customClaims: [several, single] });
    expect(toAuthorizerInput({ ...opened, customClaims })).toMatchObject({
      customClaims: [{ values: ['a, b, c'] }, { values: ['a', 'b'] }],
    });
  });

  it.each<{ kind: GatewayKind; text: string }>([
    { kind: 'ARN', text: 'arn:aws:s3:::bucket' },
    { kind: 'ARN', text: 'lc-identity' },
    { kind: 'WORKLOAD_IDENTITY', text: 'my gateway' },
  ])('should refuse $text as a gateway of kind $kind', (entry) => {
    const values = { ...NEW_TOKENS, allowedGateways: [entry] };
    expect(validateInboundAuth(values).lists.allowedGateways).toBe(
      'Enter the ARN of a gateway or the name of a workload identity.',
    );
  });

  it('should check nothing while callers sign with AWS credentials', () => {
    const values = { ...NEW_TOKENS, type: 'AWS_IAM' as const, discoveryUrl: 'x' };
    expect(validateInboundAuth(values)).toEqual(NO_INBOUND_AUTH_ERRORS);
    expect(toAuthorizerInput(values)).toEqual({ type: 'AWS_IAM' });
  });
});
