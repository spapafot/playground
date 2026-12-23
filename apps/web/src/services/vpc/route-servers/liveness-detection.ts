/** The console's names for how an endpoint notices that a peer is gone. */
export const LIVENESS_LABELS: Readonly<Record<string, string>> = {
  'bgp-keepalive': 'BGP keepalive',
  bfd: 'BFD',
};
