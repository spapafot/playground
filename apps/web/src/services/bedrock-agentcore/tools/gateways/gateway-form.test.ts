import { describe, expect, it } from 'vitest';

import { gateway } from '../tools-test-data';
import { gatewayFormValues, validateGatewayChanges } from './gateway-form';

/** The service stores an authorizer that limits nothing, which the form refuses. */
const UNLIMITED_JWT = {
  discoveryUrl: 'https://idp.example.com/.well-known/openid-configuration',
  allowedAudiences: [],
  allowedClients: [],
  allowedScopes: [],
  customClaims: [],
  allowedGateways: [],
  advertisedScopeMapping: {},
};
const firstOpened = gatewayFormValues(gateway());
const opened = gatewayFormValues(gateway({ authorizerType: 'CUSTOM_JWT', jwt: UNLIMITED_JWT }));

describe('validateGatewayChanges', () => {
  it('should save a description after an odd authorizer was stored elsewhere', () => {
    const values = { ...opened, description: 'Mine' };
    const errors = validateGatewayChanges(values, firstOpened, opened);
    expect(Object.values(errors).filter(Boolean)).toEqual([]);
  });

  it('should check the authorizer once the user changes it', () => {
    const values = { ...opened, discoveryUrl: 'https://idp.example.com' };
    const errors = validateGatewayChanges(values, firstOpened, opened);
    expect(errors.discoveryUrl).toMatch(/^Enter a URL that ends in/);
    expect(errors.allowedClients).toMatch(/^Enter allowed audiences/);
  });
});
