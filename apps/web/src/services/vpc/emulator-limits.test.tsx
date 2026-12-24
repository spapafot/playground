import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../test/test-utils';

describe('What the emulator does not do', () => {
  it.each([
    ['/vpc/vpn-connections/create', /it brings no tunnel up/],
    ['/vpc/client-vpn-endpoints/create', /no client can connect to them/],
    ['/vpc/traffic-mirror-sessions/create', /it mirrors no traffic/],
    ['/vpc/route-servers/create', /it opens no BGP session/],
  ])('should be said once on %s', async (path, text) => {
    mockApi({});

    renderApp(path);

    // One match only: the query fails for more
    expect(await screen.findByText(text)).toBeInTheDocument();
  });
});
