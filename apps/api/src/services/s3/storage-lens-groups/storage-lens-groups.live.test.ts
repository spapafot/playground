import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { callRoute } from '../shared/area-test-context.js';
import { expectLive, liveS3App } from '../shared/live-test-helpers.js';
import type { GroupFilter } from './group-filter.js';
import type { StorageLensGroup } from './storage-lens-groups-service.js';

const FILTER: GroupFilter = {
  operator: 'or',
  prefixes: ['logs/', 'audit/'],
  suffixes: [],
  tags: [{ key: 'kind', value: 'log' }],
  objectAge: { min: 1, max: 30 },
  objectSize: { min: 0, max: 1048576 },
};

describeLive('Storage Lens groups against the emulator', () => {
  // Group names allow no periods, unlike uniqueName()
  const name = `lc-s3a-group-${Date.now().toString(36)}`;
  const path = `/storage-lens-groups/${name}`;

  afterAll(async () => {
    await callRoute(liveS3App, `/api/s3${path}`, 'DELETE');
  });

  it('should create, change, tag and delete a group', async () => {
    await expectLive(201, '/storage-lens-groups', 'POST', {
      name,
      filter: FILTER,
      tags: { team: 'ops' },
    });
    const created = await expectLive<{ group: StorageLensGroup }>(200, path);
    expect(created.group).toMatchObject({ name, filter: FILTER, tags: { team: 'ops' } });
    await expectLive(409, '/storage-lens-groups', 'POST', { name, filter: FILTER });

    const suffixOnly: GroupFilter = { ...FILTER, operator: 'and', prefixes: [], tags: [] };
    await expectLive(204, path, 'PUT', {
      filter: { ...suffixOnly, suffixes: ['.log'], objectAge: null, objectSize: null },
    });
    await expectLive(204, `${path}/tags`, 'PUT', { tags: { owner: 'lens' } });
    const changed = await expectLive<{ group: StorageLensGroup }>(200, path);
    expect(changed.group.filter.suffixes).toEqual(['.log']);
    expect(changed.group.tags).toEqual({ owner: 'lens' });

    await expectLive(204, path, 'DELETE');
    await expectLive(404, path);
  });
});
