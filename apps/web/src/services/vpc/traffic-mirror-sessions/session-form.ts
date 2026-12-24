import { isDescriptionValid } from '../components/DescriptionField';
import { parseWholeNumber } from '../components/rule-values';
import type { TrafficMirrorSessionSettings, TrafficMirrorSessionSummary } from './sessions-api';

const MAX_SESSION_NUMBER = 32_766;
const MAX_VIRTUAL_NETWORK_ID = 16_777_215;
const MAX_PACKET_LENGTH = 8_500;

export const MODIFY_SEGMENT = 'modify';
export const MODIFY_TITLE = 'Modify session';

export interface SessionDraft {
  description: string;
  targetId: string | null;
  filterId: string | null;
  sessionNumber: string;
  /** Empty lets AWS choose the VNI. */
  virtualNetworkId: string;
  /** Empty mirrors the entire packet. */
  packetLength: string;
}

export type SessionErrors = Partial<Record<Exclude<keyof SessionDraft, 'description'>, string>>;

export const NEW_SESSION: SessionDraft = {
  description: '',
  targetId: null,
  filterId: null,
  sessionNumber: '1',
  virtualNetworkId: '',
  packetLength: '',
};

export function toSessionDraft(session: TrafficMirrorSessionSummary): SessionDraft {
  return {
    description: session.description ?? '',
    targetId: session.trafficMirrorTargetId,
    filterId: session.trafficMirrorFilterId,
    sessionNumber: String(session.sessionNumber ?? ''),
    virtualNetworkId: String(session.virtualNetworkId ?? ''),
    packetLength: String(session.packetLength ?? ''),
  };
}

function numberError(text: string, minimum: number, maximum: number): string | undefined {
  return parseWholeNumber(text, minimum, maximum) === null
    ? `Enter a whole number from ${minimum} to ${maximum}.`
    : undefined;
}

function optionalNumberError(text: string, minimum: number, maximum: number) {
  return text.trim() === '' ? undefined : numberError(text, minimum, maximum);
}

export function validateSession(draft: SessionDraft): SessionErrors {
  return {
    targetId: draft.targetId ? undefined : 'Select a traffic mirror target.',
    filterId: draft.filterId ? undefined : 'Select a traffic mirror filter.',
    sessionNumber: numberError(draft.sessionNumber, 1, MAX_SESSION_NUMBER),
    virtualNetworkId: optionalNumberError(draft.virtualNetworkId, 0, MAX_VIRTUAL_NETWORK_ID),
    packetLength: optionalNumberError(draft.packetLength, 1, MAX_PACKET_LENGTH),
  };
}

/** The request of a form, or null while a field is invalid. */
export function toSessionSettings(draft: SessionDraft): TrafficMirrorSessionSettings | null {
  const { targetId, filterId, description } = draft;
  const hasErrors = Object.values(validateSession(draft)).some((error) => error !== undefined);
  if (hasErrors || !targetId || !filterId || !isDescriptionValid(description)) return null;
  const toOptionalNumber = (text: string) => (text.trim() === '' ? null : Number(text));
  return {
    trafficMirrorTargetId: targetId,
    trafficMirrorFilterId: filterId,
    sessionNumber: Number(draft.sessionNumber),
    virtualNetworkId: toOptionalNumber(draft.virtualNetworkId),
    packetLength: toOptionalNumber(draft.packetLength),
    description: description.trim() || null,
  };
}

export function formatPacketLength(packetLength: number | null): string {
  return packetLength === null ? 'Entire packet' : String(packetLength);
}
