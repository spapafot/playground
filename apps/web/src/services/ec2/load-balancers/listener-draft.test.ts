import { describe, expect, it } from 'vitest';

import {
  emptyActionDraft,
  emptyListenerDraft,
  hasMessages,
  toListenerChanges,
  toListenerDraft,
  toListenerInput,
  validateAction,
  validateListener,
  type ActionDraft,
} from './listener-draft';
import { CERTIFICATE_ARN, createListener, TG_ARN } from './load-balancing-test-data';

const HTTP_80 = { protocol: 'HTTP', port: '80' };
const NO_PORTS: ReadonlySet<number> = new Set();

function forwardTo(...groups: ActionDraft['targetGroups']): ActionDraft {
  return { ...emptyActionDraft(), targetGroups: groups };
}

describe('validateAction', () => {
  it('should ask for a weight only when several target groups share the traffic', () => {
    // Arrange
    const single = forwardTo({ arn: TG_ARN, weight: '' });
    const shared = forwardTo({ arn: TG_ARN, weight: '1000' }, { arn: `${TG_ARN}2`, weight: '0' });

    // Act
    const singleErrors = validateAction(single, HTTP_80);
    const sharedErrors = validateAction(shared, HTTP_80);

    // Assert
    expect(hasMessages(singleErrors)).toBe(false);
    expect(sharedErrors.targetGroups?.map((errors) => errors.weight)).toEqual([
      'Enter a weight from 0 to 999.',
      undefined,
    ]);
  });

  it('should refuse the same target group twice', () => {
    // Arrange
    const draft = forwardTo({ arn: TG_ARN, weight: '1' }, { arn: TG_ARN, weight: '1' });

    // Act
    const errors = validateAction(draft, HTTP_80);

    // Assert
    expect(errors.targetGroups?.[1]?.arn).toBe('Choose each target group once.');
  });

  it('should refuse a redirect that leads back to the listener', () => {
    // Arrange
    const draft: ActionDraft = {
      ...emptyActionDraft(),
      type: 'redirect',
      redirect: { ...emptyActionDraft().redirect, protocol: 'HTTP', port: '80' },
    };

    // Act
    const loop = validateAction(draft, HTTP_80);
    const otherPort = validateAction(draft, { protocol: 'HTTP', port: '8080' });

    // Assert
    expect(loop.redirect?.protocol).toMatch(/goes back to the same address/);
    expect(hasMessages(otherPort)).toBe(false);
  });

  it('should refuse a response code outside 2XX, 4XX and 5XX', () => {
    // Arrange
    const draft: ActionDraft = {
      ...emptyActionDraft(),
      type: 'fixed-response',
      fixedResponse: { statusCode: '301', contentType: 'text/plain', messageBody: '' },
    };

    // Act
    const errors = validateAction(draft, HTTP_80);

    // Assert
    expect(errors.fixedResponse?.statusCode).toBe('Enter a 2XX, 4XX or 5XX response code.');
  });
});

describe('validateListener', () => {
  it('should ask an HTTPS listener for a certificate and a verifying one for a trust store', () => {
    // Arrange
    const draft = emptyListenerDraft('application', '443');
    draft.protocol = 'HTTPS';
    draft.action = forwardTo({ arn: TG_ARN, weight: '1' });
    draft.mutualAuthentication.mode = 'verify';

    // Act
    const errors = validateListener(draft, NO_PORTS);

    // Assert
    expect(errors.certificate?.certificateArn).toBe('Choose a certificate.');
    expect(errors.trustStoreArn).toBe('Choose a trust store.');
  });

  it('should refuse a port that another listener uses', () => {
    // Arrange
    const draft = emptyListenerDraft('application');

    // Act
    const errors = validateListener(draft, new Set([80]));

    // Assert
    expect(errors.port).toBe('Each listener needs its own port.');
  });
});

describe('toListenerInput', () => {
  it('should send back every setting of an HTTPS listener that was not changed', () => {
    // Arrange
    const listener = createListener({
      protocol: 'HTTPS',
      port: 443,
      sslPolicy: 'ELBSecurityPolicy-TLS13-1-3-2021-06',
      certificateArn: CERTIFICATE_ARN,
      mutualAuthentication: {
        mode: 'passthrough',
        trustStoreArn: null,
        ignoreClientCertificateExpiry: false,
        advertiseTrustStoreCaNames: false,
      },
    });

    // Act
    const input = toListenerInput(toListenerDraft('application', listener));

    // Assert
    expect(input).toEqual({
      protocol: 'HTTPS',
      port: 443,
      action: { type: 'forward', targetGroups: [{ arn: TG_ARN }] },
      sslPolicy: 'ELBSecurityPolicy-TLS13-1-3-2021-06',
      certificateArn: CERTIFICATE_ARN,
      mutualAuthentication: { mode: 'passthrough' },
    });
  });

  it('should send only the action for a Gateway Load Balancer', () => {
    // Arrange
    const draft = emptyListenerDraft('gateway');
    draft.action = forwardTo({ arn: TG_ARN, weight: '1' });

    // Act
    const input = toListenerInput(draft);

    // Assert
    expect(input).toEqual({ action: { type: 'forward', targetGroups: [{ arn: TG_ARN }] } });
  });
});

describe('toListenerChanges', () => {
  const HTTPS_DRAFT = toListenerDraft(
    'application',
    createListener({
      protocol: 'HTTPS',
      port: 443,
      sslPolicy: 'ELBSecurityPolicy-TLS13-1-3-2021-06',
      certificateArn: CERTIFICATE_ARN,
    }),
  );

  it.each([
    { setting: 'nothing', edit: {}, expected: {} },
    { setting: 'the port', edit: { port: '8443' }, expected: { port: 8443 } },
    { setting: 'the policy', edit: { sslPolicy: 'other' }, expected: { sslPolicy: 'other' } },
    {
      setting: 'the target group',
      edit: { action: forwardTo({ arn: `${TG_ARN}2`, weight: '1' }) },
      expected: { action: { type: 'forward', targetGroups: [{ arn: `${TG_ARN}2` }] } },
    },
  ])('should send $setting', ({ edit, expected }) => {
    // Act
    const changes = toListenerChanges({ ...HTTPS_DRAFT, ...edit }, HTTPS_DRAFT);

    // Assert
    expect(changes).toEqual(expected);
  });

  it('should send the TLS settings with a protocol that needs them', () => {
    // Arrange
    const loaded = toListenerDraft('application', createListener());

    // Act
    const changes = toListenerChanges({ ...HTTPS_DRAFT, port: '80' }, loaded);

    // Assert
    expect(changes).toEqual({
      protocol: 'HTTPS',
      sslPolicy: 'ELBSecurityPolicy-TLS13-1-3-2021-06',
      certificateArn: CERTIFICATE_ARN,
      mutualAuthentication: { mode: 'off' },
    });
  });
});
