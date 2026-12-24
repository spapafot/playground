import type { LivenessDetection, RouteServerPeerSettings } from './route-servers-api';

const MAX_ASN = 4_294_967_295;
const MAX_PERSIST_MINUTES = 5;
const IPV4_PATTERN = /^((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(?!$)|$)){4}$/;

export const ASN_ERROR = `Enter a whole number from 1 to ${MAX_ASN}.`;
export const PEER_ADDRESS_ERROR = 'Enter an IPv4 address.';
export const DEFAULT_PERSIST_MINUTES = 1;
export const PERSIST_MINUTES: readonly number[] = Array.from(
  { length: MAX_PERSIST_MINUTES },
  (_unused, index) => index + 1,
);

/** Any ASN up to 32 bits; null for anything else. */
export function parseAsn(text: string): number | null {
  const asn = /^\d+$/.test(text.trim()) ? Number(text) : Number.NaN;
  return asn >= 1 && asn <= MAX_ASN ? asn : null;
}

export function parseIpv4Address(text: string): string | null {
  const address = text.trim();
  return IPV4_PATTERN.test(address) ? address : null;
}

export function formatMinutes(minutes: number | null): string {
  if (minutes === null) return '-';
  return minutes === 1 ? '1 minute' : `${minutes} minutes`;
}

export interface PeerDraft {
  endpointId: string | null;
  peerAddress: string;
  peerAsn: string;
  livenessDetection: LivenessDetection;
}

export const NEW_PEER: PeerDraft = {
  endpointId: null,
  peerAddress: '',
  peerAsn: '',
  livenessDetection: 'bgp-keepalive',
};

/** The request of the peer form, or null while a field is invalid. */
export function toPeerSettings(draft: PeerDraft): RouteServerPeerSettings | null {
  const peerAddress = parseIpv4Address(draft.peerAddress);
  const peerAsn = parseAsn(draft.peerAsn);
  if (draft.endpointId === null || peerAddress === null || peerAsn === null) return null;
  return {
    endpointId: draft.endpointId,
    peerAddress,
    peerAsn,
    livenessDetection: draft.livenessDetection,
  };
}
