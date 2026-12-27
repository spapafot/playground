// Fixtures for the web address tests, shaped like the emulator's answers.
import type { WebAddressSummary } from './web-addresses-types';

export const WEB_ADDRESSES_API = '/api/lightsail/web-addresses';

export function webAddressApi(name: string, suffix = ''): string {
  return `${WEB_ADDRESSES_API}/${encodeURIComponent(name)}${suffix}`;
}

export function testWebAddress(overrides: Partial<WebAddressSummary> = {}): WebAddressSummary {
  const name = overrides.name ?? 'mysite';
  return {
    name,
    webAddress: `${name}.amazonlightsail.com`,
    parentName: name.includes('.') ? name.slice(name.indexOf('.') + 1) : null,
    state: 'UNATTACHED',
    createdAt: '2026-12-27T08:34:12.594Z',
    attachedResource: null,
    attachingResource: null,
    ...overrides,
  };
}
