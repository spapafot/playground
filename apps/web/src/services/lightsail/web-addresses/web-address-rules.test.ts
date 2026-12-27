import { describe, expect, it } from 'vitest';

import { testDistribution } from '../networking/networking-test-data';
import { attachmentBlocker, webAddressBlockers, webAddressNameError } from './web-address-rules';
import { testWebAddress } from './web-addresses-test-data';

describe('webAddressNameError', () => {
  it.each(['a', '1a', 'my-site', 'blog.mysite', 'a'.repeat(39)])('should take "%s"', (name) => {
    expect(webAddressNameError(name)).toBeNull();
  });

  it.each([
    ['', /Enter a web address name/],
    ['a'.repeat(40), /at most 39 characters/],
    ['a.b.c', /at most one period/],
    ['My-site', /lower-case letters/],
    ['-a', /Start and end each part/],
    ['blog.', /Start and end each part/],
    ['xn--abc', /can't start with xn--/],
    ['blog.xn--abc', /can't start with xn--/],
  ])('should refuse "%s"', (name, message) => {
    expect(webAddressNameError(name)).toMatch(message);
  });
});

describe('attachmentBlocker', () => {
  it('should let a deployed distribution without a certificate take a web address', () => {
    expect(attachmentBlocker(testDistribution())).toBeNull();
  });

  it.each([
    [
      { webAddress: { name: 'shop', state: 'Attached', errorDetails: null } },
      'It has the web address shop.amazonlightsail.com.',
    ],
    [{ certificateName: 'cert-1' }, 'It uses the custom domains of the certificate cert-1.'],
    [{ status: 'InProgress' }, 'It is not deployed yet.'],
  ])('should name the reason for %o', (overrides, reason) => {
    expect(attachmentBlocker(testDistribution(overrides))).toBe(reason);
  });
});

describe('webAddressBlockers', () => {
  it.each([
    ['UNATTACHED', ['attach', 'delete']],
    ['ATTACHED', ['detach', 'transfer']],
    ['CREATE_FAILED', ['delete']],
    ['CREATING', []],
    ['ATTACHING', []],
    ['TRANSFERRING', []],
  ])('should offer only what works while the state is %s', (state, expected) => {
    // Act
    const blockers = webAddressBlockers(testWebAddress({ state }));

    // Assert
    const usable = Object.entries(blockers).filter(([, reason]) => reason === null);
    expect(usable.map(([action]) => action)).toEqual(expected);
  });
});
