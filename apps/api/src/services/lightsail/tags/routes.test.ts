import {
  LightsailClient,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  callRoute,
  createTestLightsailContext,
  lightsailError,
  withApiErrors,
} from '../lightsail-test-context.js';
import { createTagsRoutes } from './routes.js';

const lightsailMock = mockClient(LightsailClient);
const routes = withApiErrors(createTagsRoutes(createTestLightsailContext()));

const taggedWith = () =>
  lightsailMock.commandCalls(TagResourceCommand).map((call) => call.args[0].input.tags);
const untaggedKeys = () =>
  lightsailMock.commandCalls(UntagResourceCommand).map((call) => call.args[0].input.tagKeys);

beforeEach(() => {
  lightsailMock.reset();
  lightsailMock.on(TagResourceCommand).resolves({});
  lightsailMock.on(UntagResourceCommand).resolves({});
});

describe('PUT /tags/:resourceName', () => {
  it('should save only what the user changed since the form was opened', async () => {
    const response = await callRoute(routes, '/tags/web-1', 'PUT', {
      loaded: [{ key: 'env', value: 'dev' }, { key: 'solo' }, { key: 'old', value: '1' }],
      tags: [{ key: 'env', value: 'prod' }, { key: 'solo' }, { key: 'new' }],
    });

    expect(response.status).toBe(204);
    expect(untaggedKeys()).toEqual([['old']]);
    expect(taggedWith()).toEqual([[{ key: 'env', value: 'prod' }, { key: 'new' }]]);
  });

  it('should send nothing when the tags are the same', async () => {
    await callRoute(routes, '/tags/web-1', 'PUT', {
      loaded: [{ key: 'solo' }],
      tags: [{ key: 'solo', value: '' }],
    });

    expect(lightsailMock.calls()).toHaveLength(0);
  });

  it('should put the removed tags back when the new ones are refused', async () => {
    lightsailMock
      .on(TagResourceCommand)
      .rejectsOnce(lightsailError('InvalidInputException', 'Bad tag'))
      .resolves({});

    const response = await callRoute(routes, '/tags/web-1', 'PUT', {
      loaded: [{ key: 'solo' }, { key: 'old', value: '1' }],
      tags: [{ key: 'new', value: 'x' }],
    });

    expect(response.status).toBe(400);
    expect(taggedWith()).toEqual([
      [{ key: 'new', value: 'x' }],
      [{ key: 'solo' }, { key: 'old', value: '1' }],
    ]);
  });

  it('should remove nothing without the tags that the form was opened with', async () => {
    await callRoute(routes, '/tags/web-1', 'PUT', { tags: [{ key: 'env', value: 'prod' }] });

    expect(untaggedKeys()).toEqual([]);
    expect(taggedWith()).toEqual([[{ key: 'env', value: 'prod' }]]);
  });
});
