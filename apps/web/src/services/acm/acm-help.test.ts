import { describe, expect, it } from 'vitest';

import { loadTopicHelp } from '../../shell/topic-help';

describe('help of Certificate Manager', () => {
  it.each([
    'Fully qualified domain name',
    'Allow export',
    'Validation method',
    'Key algorithm',
    'Certificate details',
    'Certificate chain',
    'Tags',
  ])('should have a text for the Info link "%s"', async (topic) => {
    const help = await loadTopicHelp('acm', topic);

    expect(help?.paragraphs.length).toBeGreaterThan(0);
    expect(help?.documentationUrl).toContain('/acm/');
  });
});
