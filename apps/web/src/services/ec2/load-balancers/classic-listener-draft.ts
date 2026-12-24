import {
  emptyCertificateDraft,
  toCertificateInput,
  validateCertificate,
  type CertificateDraft,
  type CertificateErrors,
} from './certificate-draft';
import { DEFAULT_LISTENER_PORT, isSecureProtocol, validatePort } from './listener-protocols';
import type { ClassicListenerInput } from './load-balancer-types';

export const CLASSIC_PROTOCOLS: readonly string[] = ['HTTP', 'HTTPS', 'TCP', 'SSL'];
const HTTP_PROTOCOLS: readonly string[] = ['HTTP', 'HTTPS'];
const TCP_PROTOCOLS: readonly string[] = ['TCP', 'SSL'];

export interface ClassicListenerDraft {
  protocol: string;
  port: string;
  instanceProtocol: string;
  instancePort: string;
  certificate: CertificateDraft;
}

export interface ClassicListenerErrors {
  port?: string;
  instancePort?: string;
  certificate?: CertificateErrors;
}

export function emptyClassicListener(
  port: string = String(DEFAULT_LISTENER_PORT),
): ClassicListenerDraft {
  return {
    protocol: 'HTTP',
    port,
    instanceProtocol: 'HTTP',
    instancePort: String(DEFAULT_LISTENER_PORT),
    certificate: emptyCertificateDraft(),
  };
}

/** An HTTP or HTTPS listener goes to HTTP or HTTPS instances, a TCP or SSL one to TCP or SSL. */
export function instanceProtocolsFor(protocol: string): readonly string[] {
  return HTTP_PROTOCOLS.includes(protocol) ? HTTP_PROTOCOLS : TCP_PROTOCOLS;
}

/** The draft with another listener protocol, and an instance protocol that fits it. */
export function withProtocol(draft: ClassicListenerDraft, protocol: string): ClassicListenerDraft {
  const instanceProtocols = instanceProtocolsFor(protocol);
  return {
    ...draft,
    protocol,
    instanceProtocol: instanceProtocols.includes(draft.instanceProtocol)
      ? draft.instanceProtocol
      : (instanceProtocols[0] ?? draft.instanceProtocol),
  };
}

export function validateClassicListener(
  draft: ClassicListenerDraft,
  usedPorts: ReadonlySet<number>,
): ClassicListenerErrors {
  return {
    port:
      validatePort(draft.port) ??
      (usedPorts.has(Number(draft.port)) ? 'Each listener needs its own port.' : undefined),
    instancePort: validatePort(draft.instancePort),
    certificate: isSecureProtocol(draft.protocol)
      ? validateCertificate(draft.certificate)
      : undefined,
  };
}

export function toClassicListenerInput(draft: ClassicListenerDraft): ClassicListenerInput {
  return {
    protocol: draft.protocol,
    port: Number(draft.port),
    instanceProtocol: draft.instanceProtocol,
    instancePort: Number(draft.instancePort),
    ...(isSecureProtocol(draft.protocol) ? toCertificateInput(draft.certificate) : {}),
  };
}
