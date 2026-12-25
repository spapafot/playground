import { describe, expect, it } from 'vitest';
import { describeMissingResource } from './missing-resource.js';

describe('describeMissingResource', () => {
  it.each([
    ['Invalid Method identifier specified', 'method'],
    ['Invalid Response status code specified', 'response'],
    ['Invalid API Key identifier specified', 'API key'],
    ['Invalid API identifier specified 000000000000:a1b2c3d4e5', 'API'],
    ['Invalid Vpc Link identifier specified', 'VPC link'],
    ['Invalid domain name identifier specified', 'domain name'],
    ['Invalid Usage Plan ID specified', 'usage plan'],
    ['Invalid model name specified: Pet', 'model'],
    ['Unable to find ApiMapping with ID abc123', 'API mapping'],
  ])('should say what is missing for "%s"', (message, resource) => {
    expect(describeMissingResource(message)).toBe(
      `The ${resource} does not exist any more. Open the page again to see the current state.`,
    );
  });

  it('should leave another text as it is', () => {
    const message = "The settings for the Route with key 'GET /pets' does not exist";
    expect(describeMissingResource(message)).toBe(message);
  });
});
