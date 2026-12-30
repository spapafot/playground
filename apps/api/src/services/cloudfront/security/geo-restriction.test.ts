import { CloudFrontClient, type GeoRestriction } from '@aws-sdk/client-cloudfront';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createTestRoutes,
  DISTRIBUTION_ID,
  fullConfig,
  mockDistribution,
  savedConfigs,
} from '../test-distribution.js';

const cloudFront = mockClient(CloudFrontClient);
const send = createTestRoutes();
const PATH = `/distributions/${DISTRIBUTION_ID}`;
const NONE = { type: 'none', countries: [] };
/** What the distribution of the tests has. */
const GREECE = { type: 'whitelist', countries: ['GR'] };

beforeEach(() => {
  cloudFront.reset();
  mockDistribution(cloudFront, fullConfig());
});

const save = (body: unknown) => send('PUT', `${PATH}/geo-restriction`, body);

function mockRestriction(GeoRestriction: GeoRestriction): void {
  mockDistribution(cloudFront, { ...fullConfig(), Restrictions: { GeoRestriction } });
}

describe('the geographic restriction of a distribution', () => {
  it('should be part of the distribution', async () => {
    const { body } = await send('GET', PATH);

    expect(body.distribution.geoRestriction).toEqual(GREECE);
  });

  it('should change nothing else', async () => {
    const { status } = await save({
      type: 'blacklist',
      countries: ['FR', 'DE'],
      loaded: GREECE,
    });

    expect(status).toBe(204);
    const Restrictions = {
      GeoRestriction: { RestrictionType: 'blacklist', Quantity: 2, Items: ['FR', 'DE'] },
    };
    expect(savedConfigs(cloudFront)).toEqual([{ ...fullConfig(), Restrictions }]);
  });

  it('should send no list of countries when it is turned off', async () => {
    await save({ ...NONE, loaded: GREECE });

    expect(savedConfigs(cloudFront)[0]?.Restrictions).toEqual({
      GeoRestriction: { RestrictionType: 'none', Quantity: 0 },
    });
  });

  it('should refuse countries that were chosen for the other kind of list', async () => {
    mockRestriction({ RestrictionType: 'blacklist', Quantity: 1, Items: ['GR'] });

    const { status, body } = await save({
      type: 'whitelist',
      countries: ['GR', 'CY'],
      loaded: GREECE,
    });

    expect(status).toBe(409);
    expect(body.error.code).toBe('ChangedSinceOpened');
    expect(savedConfigs(cloudFront)).toEqual([]);
  });

  it('should refuse a text that is no country code', async () => {
    const { status } = await save({ type: 'whitelist', countries: ['Greece'], loaded: GREECE });

    expect(status).toBe(400);
  });
});
