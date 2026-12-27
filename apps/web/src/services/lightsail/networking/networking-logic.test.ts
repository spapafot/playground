import { describe, expect, it } from 'vitest';

import {
  cachingDraftErrors,
  hasCachingErrors,
  presetDraft,
  toCachingDraft,
  toCachingInput,
} from './distribution-cache-model';
import { isOriginChanged, toOriginDraft, toOriginInput } from './distribution-origin';
import {
  alternativeNamesError,
  cookieDurationError,
  firstFreeName,
  formatCookieDuration,
  formatProtocol,
  healthCheckPathError,
  parsePort,
} from './networking-format';
import { testDistribution } from './networking-test-data';

describe('networking format', () => {
  describe('firstFreeName', () => {
    it('should skip the numbers other resources use', () => {
      // Act
      const name = firstFreeName('LoadBalancer-', ['LoadBalancer-1', 'LoadBalancer-2', 'other']);

      // Assert
      expect(name).toBe('LoadBalancer-3');
    });
  });

  describe('parsePort', () => {
    it.each([
      ['80', 80],
      [' 8080 ', 8080],
      ['0', null],
      ['65536', null],
      ['8.5', null],
      ['', null],
    ])('should read %j as %j', (text, port) => {
      // Act
      const parsed = parsePort(text);

      // Assert
      expect(parsed).toBe(port);
    });
  });

  describe('healthCheckPathError', () => {
    it.each([
      ['/', null],
      ['/health', null],
      ['health', 'Start the path with /.'],
      ['/a b', 'Use a path without spaces.'],
    ])('should answer %j for %j', (path, error) => {
      // Act
      const result = healthCheckPathError(path);

      // Assert
      expect(result).toBe(error);
    });
  });

  describe('alternativeNamesError', () => {
    it.each([
      ['', null],
      ['www.example.com, api.example.com', null],
      ['not a domain', 'not is not a domain name.'],
      ['*.example.com', '*.example.com is not a domain name.'],
      ['a.example.com a.example.com', 'Enter each domain name once.'],
      ['example.com', 'The primary domain is already covered; leave it out here.'],
    ])('should check %j', (text, error) => {
      // Act
      const result = alternativeNamesError(text, 'example.com');

      // Assert
      expect(result).toBe(error);
    });
  });

  describe('cookieDurationError', () => {
    it('should accept one second to one week only', () => {
      // Act
      const results = ['1', '604800', '0', '604801', 'abc'].map(cookieDurationError);

      // Assert
      expect(results.map((result) => result === null)).toEqual([true, true, false, false, false]);
    });
  });

  describe('formatCookieDuration', () => {
    it.each([
      [86_400, '86,400 seconds (1 day)'],
      [7200, '7,200 seconds (2 hours)'],
      [90, '90 seconds'],
      [null, '-'],
    ])('should write %j as %j', (seconds, text) => {
      // Act
      const result = formatCookieDuration(seconds);

      // Assert
      expect(result).toBe(text);
    });
  });

  describe('formatProtocol', () => {
    it('should spell out HTTP_HTTPS', () => {
      // Act
      const texts = [formatProtocol('HTTP'), formatProtocol('HTTP_HTTPS'), formatProtocol(null)];

      // Assert
      expect(texts).toEqual(['HTTP', 'HTTP and HTTPS', '-']);
    });
  });
});

describe('distribution caching model', () => {
  it('should send the full settings of the dynamic content preset', () => {
    // Act
    const input = toCachingInput(presetDraft('dynamic-content'));

    // Assert
    expect(input).toEqual({
      defaultCacheBehavior: { behavior: 'cache' },
      cacheBehaviorSettings: {
        defaultTTL: 0,
        minimumTTL: 0,
        maximumTTL: 31_536_000,
        allowedHTTPMethods: 'GET,HEAD,OPTIONS,PUT,PATCH,POST,DELETE',
        cachedHTTPMethods: 'GET,HEAD',
        forwardedCookies: { option: 'all', cookiesAllowList: [] },
        forwardedHeaders: { option: 'none', headersAllowList: [] },
        forwardedQueryStrings: { option: true, queryStringsAllowList: [] },
      },
      cacheBehaviors: [],
    });
  });

  it('should keep allow lists only for the allow-list options and trim override paths', () => {
    // Arrange
    const draft = presetDraft('cache-nothing');
    draft.settings.cookies = 'allow-list';
    draft.settings.cookieNames = 'session, cart';
    draft.settings.headers = 'all';
    draft.settings.headerNames = ['Host'];
    draft.perPath = [{ path: ' images/* ', behavior: 'cache' }];

    // Act
    const input = toCachingInput(draft);

    // Assert
    expect(input.defaultCacheBehavior).toEqual({ behavior: 'dont-cache' });
    expect(input.cacheBehaviorSettings?.forwardedCookies).toEqual({
      option: 'allow-list',
      cookiesAllowList: ['session', 'cart'],
    });
    expect(input.cacheBehaviorSettings?.forwardedHeaders).toEqual({
      option: 'all',
      headersAllowList: [],
    });
    expect(input.cacheBehaviors).toEqual([{ path: 'images/*', behavior: 'cache' }]);
  });

  it('should report TTLs out of order, empty allow lists and repeated paths', () => {
    // Arrange
    const draft = presetDraft('cache-everything');
    draft.settings.minimumTtl = '100';
    draft.settings.defaultTtl = '50';
    draft.settings.headers = 'allow-list';
    draft.perPath = [
      { path: 'a/*', behavior: 'cache' },
      { path: 'a/*', behavior: 'dont-cache' },
      { path: '', behavior: 'cache' },
    ];

    // Act
    const errors = cachingDraftErrors(draft);

    // Assert
    expect(errors.defaultTtl).toBe('The default TTL must be at least the minimum TTL.');
    expect(errors.headerNames).toBe('Choose at least one header.');
    expect(errors.perPath).toEqual([
      'Each path can have one behavior.',
      'Each path can have one behavior.',
      'Enter a path, such as images/* or *.css.',
    ]);
    expect(hasCachingErrors(errors)).toBe(true);
  });

  it('should fill the defaults for a distribution created without settings', () => {
    // Act
    const draft = toCachingDraft(
      testDistribution({
        defaultCacheBehavior: { behavior: 'dont-cache' },
        cacheBehaviorSettings: null,
        cacheBehaviors: [{ path: 'img/*', behavior: 'cache' }],
      }),
    );

    // Assert
    expect(draft).toEqual({
      ...presetDraft('cache-nothing'),
      perPath: [{ path: 'img/*', behavior: 'cache' }],
    });
    expect(hasCachingErrors(cachingDraftErrors(draft))).toBe(false);
  });
});

describe('distribution origin', () => {
  it('should leave out how a bucket origin is reached', () => {
    // Act
    const input = toOriginInput(
      {
        resourceType: 'Bucket',
        name: 'lc-ls-net-bucket',
        protocolPolicy: 'https-only',
        ipAddressType: 'ipv6',
      },
      'us-east-1',
    );

    // Assert
    expect(input).toEqual({
      name: 'lc-ls-net-bucket',
      regionName: 'us-east-1',
      protocolPolicy: undefined,
      ipAddressType: undefined,
    });
  });

  it('should send the IP address type of an instance only when one was chosen', () => {
    const draft = toOriginDraft(testDistribution().origin);

    expect(toOriginInput(draft, 'us-east-1').ipAddressType).toBeUndefined();
    expect(toOriginInput({ ...draft, ipAddressType: 'ipv6' }, 'us-east-1').ipAddressType).toBe(
      'ipv6',
    );
  });

  it('should count IPv4 as unchanged for an origin without an IP address type', () => {
    const { origin } = testDistribution();
    const draft = toOriginDraft(origin);

    expect(isOriginChanged({ ...draft, ipAddressType: 'ipv4' }, origin)).toBe(false);
    expect(isOriginChanged({ ...draft, ipAddressType: 'dualstack' }, origin)).toBe(true);
  });

  it('should tell a changed protocol policy from the saved origin', () => {
    // Arrange
    const origin = testDistribution().origin;
    const draft = toOriginDraft(origin);

    // Act
    const unchanged = isOriginChanged(draft, origin);
    const changed = isOriginChanged({ ...draft, protocolPolicy: 'https-only' }, origin);

    // Assert
    expect(unchanged).toBe(false);
    expect(changed).toBe(true);
  });
});
