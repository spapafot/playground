import { describe, expect, it } from 'vitest';

import { toDistributionInput } from './load-balancer-distribution';

describe('toDistributionInput', () => {
  it.each([
    { listeners: ['HTTP'], protocolPolicy: 'http-only' },
    { listeners: ['HTTPS', 'HTTP'], protocolPolicy: 'http-only' },
    { listeners: ['HTTPS'], protocolPolicy: 'https-only' },
    { listeners: [], protocolPolicy: 'http-only' },
  ])('should reach the listeners $listeners with $protocolPolicy', (test) => {
    const input = toDistributionInput({ name: 'web', dnsName: '127.0.0.1:9910' }, test.listeners);

    expect(input.origin).toMatchObject({
      domainName: '127.0.0.1:9910',
      protocolPolicy: test.protocolPolicy,
    });
  });
});
