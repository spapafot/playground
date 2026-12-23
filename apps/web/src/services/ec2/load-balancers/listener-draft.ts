import {
  emptyCertificateDraft,
  toCertificateInput,
  validateCertificate,
  type CertificateDraft,
  type CertificateErrors,
} from './certificate-draft';
import {
  DEFAULT_LISTENER_PORT,
  isSecureProtocol,
  LISTENER_PROTOCOLS,
  validatePort,
} from './listener-protocols';
import type {
  Elbv2LoadBalancerType,
  ListenerAction,
  ListenerActionInput,
  ListenerChanges,
  ListenerInput,
  ListenerSummary,
} from './load-balancer-types';
import { isWholeNumberIn } from '../shared/whole-number';

// The limits of CreateListener
export const MAX_TARGET_GROUPS = 5;
export const MAX_WEIGHT = 999;
export const MAX_MESSAGE_BODY_LENGTH = 1024;
const MAX_STICKINESS_SECONDS = 604_800;
const DEFAULT_STICKINESS_SECONDS = 3600;
const MAX_REDIRECT_PART_LENGTH = 128;

const HOST_PLACEHOLDER = '#{host}';
const PORT_PLACEHOLDER = '#{port}';
const PROTOCOL_PLACEHOLDER = '#{protocol}';
const PATH_PLACEHOLDER = '/#{path}';
const QUERY_PLACEHOLDER = '#{query}';
export const DEFAULT_SSL_POLICY = 'ELBSecurityPolicy-TLS13-1-2-2021-06';

export type RoutingActionType = ListenerActionInput['type'];

export interface TargetGroupDraft {
  arn: string | null;
  weight: string;
}

export interface RedirectDraft {
  protocol: string;
  host: string;
  port: string;
  path: string;
  query: string;
  statusCode: 'HTTP_301' | 'HTTP_302';
}

export interface FixedResponseDraft {
  statusCode: string;
  contentType: string;
  messageBody: string;
}

/** Holds the fields of all three actions, so switching between the tiles loses nothing. */
export interface ActionDraft {
  type: RoutingActionType;
  targetGroups: TargetGroupDraft[];
  isSticky: boolean;
  stickinessSeconds: string;
  redirect: RedirectDraft;
  fixedResponse: FixedResponseDraft;
}

export interface ActionErrors {
  targetGroups?: Array<{ arn?: string; weight?: string }>;
  stickinessSeconds?: string;
  redirect?: Partial<Record<keyof RedirectDraft, string>>;
  fixedResponse?: Partial<Record<keyof FixedResponseDraft, string>>;
}

export type MutualAuthenticationMode = 'off' | 'passthrough' | 'verify';

export interface ListenerDraft {
  protocol: string;
  port: string;
  action: ActionDraft;
  sslPolicy: string;
  certificate: CertificateDraft;
  mutualAuthentication: {
    mode: MutualAuthenticationMode;
    trustStoreArn: string | null;
    ignoreClientCertificateExpiry: boolean;
    advertiseTrustStoreCaNames: boolean;
  };
  alpnPolicy: string;
}

export interface ListenerErrors {
  port?: string;
  action?: ActionErrors;
  certificate?: CertificateErrors;
  trustStoreArn?: string;
}

const DEFAULT_ALPN_POLICY = 'None';

export function emptyActionDraft(): ActionDraft {
  return {
    type: 'forward',
    targetGroups: [{ arn: null, weight: '1' }],
    isSticky: false,
    stickinessSeconds: String(DEFAULT_STICKINESS_SECONDS),
    redirect: {
      protocol: 'HTTPS',
      host: HOST_PLACEHOLDER,
      port: '443',
      path: PATH_PLACEHOLDER,
      query: QUERY_PLACEHOLDER,
      statusCode: 'HTTP_301',
    },
    fixedResponse: { statusCode: '503', contentType: 'text/plain', messageBody: '' },
  };
}

export function emptyListenerDraft(
  type: Elbv2LoadBalancerType,
  port: string = String(DEFAULT_LISTENER_PORT),
): ListenerDraft {
  return {
    protocol: LISTENER_PROTOCOLS[type][0] ?? '',
    port,
    action: emptyActionDraft(),
    sslPolicy: DEFAULT_SSL_POLICY,
    certificate: emptyCertificateDraft(),
    mutualAuthentication: {
      mode: 'off',
      trustStoreArn: null,
      ignoreClientCertificateExpiry: false,
      advertiseTrustStoreCaNames: false,
    },
    alpnPolicy: DEFAULT_ALPN_POLICY,
  };
}

const EDITABLE_ACTIONS: readonly string[] = [
  'forward',
  'redirect',
  'fixed-response',
] satisfies RoutingActionType[];

/** The forms have one routing action, and none that authenticates or validates before it. */
export function canEditActions(actions: readonly ListenerAction[]): boolean {
  return actions.length === 1 && EDITABLE_ACTIONS.includes(actions[0]?.type ?? '');
}

export function toActionDraft(action: ListenerAction | undefined): ActionDraft {
  const draft = emptyActionDraft();
  if (!action) return draft;
  const { redirect, fixedResponse } = action;
  return {
    type: action.type as RoutingActionType,
    targetGroups:
      action.targetGroups.length > 0
        ? action.targetGroups.map((group) => ({
            arn: group.arn,
            weight: String(group.weight ?? 1),
          }))
        : draft.targetGroups,
    isSticky: action.stickinessSeconds !== null,
    stickinessSeconds: String(action.stickinessSeconds ?? draft.stickinessSeconds),
    redirect: redirect
      ? {
          protocol: redirect.protocol ?? PROTOCOL_PLACEHOLDER,
          host: redirect.host ?? HOST_PLACEHOLDER,
          port: redirect.port ?? PORT_PLACEHOLDER,
          path: redirect.path ?? PATH_PLACEHOLDER,
          query: redirect.query ?? QUERY_PLACEHOLDER,
          statusCode: redirect.statusCode === 'HTTP_302' ? 'HTTP_302' : 'HTTP_301',
        }
      : draft.redirect,
    fixedResponse: fixedResponse
      ? {
          statusCode: fixedResponse.statusCode ?? '',
          contentType: fixedResponse.contentType ?? '',
          messageBody: fixedResponse.messageBody ?? '',
        }
      : draft.fixedResponse,
  };
}

export function toListenerDraft(
  type: Elbv2LoadBalancerType,
  listener: ListenerSummary,
): ListenerDraft {
  const draft = emptyListenerDraft(type);
  const mutual = listener.mutualAuthentication;
  return {
    protocol: listener.protocol ?? '',
    port: String(listener.port ?? ''),
    action: toActionDraft(listener.defaultActions[0]),
    sslPolicy: listener.sslPolicy ?? draft.sslPolicy,
    certificate: emptyCertificateDraft(listener.certificateArn),
    mutualAuthentication: mutual
      ? { ...mutual, mode: mutual.mode as MutualAuthenticationMode }
      : draft.mutualAuthentication,
    alpnPolicy: listener.alpnPolicy ?? DEFAULT_ALPN_POLICY,
  };
}

function validateForward(draft: ActionDraft): ActionErrors {
  const isWeighted = draft.targetGroups.length > 1;
  return {
    targetGroups: draft.targetGroups.map((group, index) => {
      const isRepeated = draft.targetGroups
        .slice(0, index)
        .some((earlier) => earlier.arn !== null && earlier.arn === group.arn);
      return {
        arn: !group.arn
          ? 'Choose a target group.'
          : isRepeated
            ? 'Choose each target group once.'
            : undefined,
        weight:
          isWeighted && !isWholeNumberIn(group.weight, 0, MAX_WEIGHT)
            ? `Enter a weight from 0 to ${MAX_WEIGHT}.`
            : undefined,
      };
    }),
    stickinessSeconds:
      draft.isSticky && !isWholeNumberIn(draft.stickinessSeconds, 1, MAX_STICKINESS_SECONDS)
        ? `Enter a duration from 1 to ${MAX_STICKINESS_SECONDS} seconds.`
        : undefined,
  };
}

function isUnchangedRedirect(
  redirect: RedirectDraft,
  listener: Pick<ListenerDraft, 'protocol' | 'port'>,
): boolean {
  return (
    [PROTOCOL_PLACEHOLDER, listener.protocol].includes(redirect.protocol) &&
    [PORT_PLACEHOLDER, listener.port].includes(redirect.port) &&
    redirect.host === HOST_PLACEHOLDER &&
    redirect.path === PATH_PLACEHOLDER &&
    redirect.query === QUERY_PLACEHOLDER
  );
}

function validateRedirect(
  redirect: RedirectDraft,
  listener: Pick<ListenerDraft, 'protocol' | 'port'>,
): ActionErrors {
  const tooLong = (text: string) =>
    text.length > MAX_REDIRECT_PART_LENGTH
      ? `Enter up to ${MAX_REDIRECT_PART_LENGTH} characters.`
      : undefined;
  const portError =
    redirect.port === PORT_PLACEHOLDER || validatePort(redirect.port) === undefined
      ? undefined
      : `Enter a port from 1 to 65535, or ${PORT_PLACEHOLDER}.`;
  return {
    redirect: {
      protocol: isUnchangedRedirect(redirect, listener)
        ? 'This redirect goes back to the same address. Change the protocol, port, host, path or query.'
        : undefined,
      port: portError,
      host: redirect.host.trim() ? tooLong(redirect.host) : 'Enter a host.',
      path: redirect.path.startsWith('/') ? tooLong(redirect.path) : 'The path must begin with /.',
      query: tooLong(redirect.query),
    },
  };
}

function validateFixedResponse(response: FixedResponseDraft): ActionErrors {
  return {
    fixedResponse: {
      statusCode: /^[245]\d\d$/.test(response.statusCode)
        ? undefined
        : 'Enter a 2XX, 4XX or 5XX response code.',
      messageBody:
        response.messageBody.length > MAX_MESSAGE_BODY_LENGTH
          ? `Enter up to ${MAX_MESSAGE_BODY_LENGTH} characters.`
          : undefined,
    },
  };
}

/** The listener is the one the action belongs to: a redirect must not lead back to it. */
export function validateAction(
  draft: ActionDraft,
  listener: Pick<ListenerDraft, 'protocol' | 'port'>,
): ActionErrors {
  switch (draft.type) {
    case 'forward':
      return validateForward(draft);
    case 'redirect':
      return validateRedirect(draft.redirect, listener);
    case 'fixed-response':
      return validateFixedResponse(draft.fixedResponse);
  }
}

/** Other listeners' ports: each listener of a load balancer needs its own. */
export function validateListener(
  draft: ListenerDraft,
  usedPorts: ReadonlySet<number>,
): ListenerErrors {
  // A Gateway Load Balancer's listener has no protocol and no port
  const hasPort = draft.protocol !== '';
  return {
    port: hasPort
      ? (validatePort(draft.port) ??
        (usedPorts.has(Number(draft.port)) ? 'Each listener needs its own port.' : undefined))
      : undefined,
    action: validateAction(draft.action, draft),
    certificate: isSecureProtocol(draft.protocol)
      ? validateCertificate(draft.certificate)
      : undefined,
    trustStoreArn:
      draft.protocol === 'HTTPS' &&
      draft.mutualAuthentication.mode === 'verify' &&
      !draft.mutualAuthentication.trustStoreArn
        ? 'Choose a trust store.'
        : undefined,
  };
}

/** Whether any message is set, however deep the form keeps it. */
export function hasMessages(errors: unknown): boolean {
  if (typeof errors === 'string') return true;
  if (typeof errors !== 'object' || errors === null) return false;
  return Object.values(errors).some(hasMessages);
}

export function toActionInput(draft: ActionDraft): ListenerActionInput {
  switch (draft.type) {
    case 'forward': {
      const isWeighted = draft.targetGroups.length > 1;
      return {
        type: 'forward',
        targetGroups: draft.targetGroups.map((group) => ({
          arn: group.arn ?? '',
          weight: isWeighted ? Number(group.weight) : undefined,
        })),
        stickinessSeconds: draft.isSticky ? Number(draft.stickinessSeconds) : undefined,
      };
    }
    case 'redirect':
      return { type: 'redirect', ...draft.redirect };
    case 'fixed-response':
      return {
        type: 'fixed-response',
        statusCode: draft.fixedResponse.statusCode,
        contentType: draft.fixedResponse.contentType || undefined,
        messageBody: draft.fixedResponse.messageBody || undefined,
      };
  }
}

export function toListenerInput(draft: ListenerDraft): ListenerInput {
  const action = toActionInput(draft.action);
  if (draft.protocol === '') return { action };
  const input: ListenerInput = { protocol: draft.protocol, port: Number(draft.port), action };
  if (!isSecureProtocol(draft.protocol)) return input;
  const { mode, trustStoreArn, ...verifyOptions } = draft.mutualAuthentication;
  return {
    ...input,
    sslPolicy: draft.sslPolicy,
    ...toCertificateInput(draft.certificate),
    ...(draft.protocol === 'TLS'
      ? { alpnPolicy: draft.alpnPolicy }
      : {
          mutualAuthentication:
            mode === 'verify'
              ? { mode, trustStoreArn: trustStoreArn ?? '', ...verifyOptions }
              : { mode },
        }),
  };
}

function isSame(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** Only the settings that differ from the loaded ones. Another protocol brings all its settings. */
export function toListenerChanges(
  draft: ListenerDraft,
  loadedDraft: ListenerDraft,
): ListenerChanges {
  const next = toListenerInput(draft);
  const loaded = toListenerInput(loadedDraft);
  const action = isSame(next.action, loaded.action) ? undefined : next.action;
  const port = next.port === loaded.port ? undefined : next.port;
  if (next.protocol !== loaded.protocol) return { ...next, port, action };
  return {
    port,
    action,
    sslPolicy: next.sslPolicy === loaded.sslPolicy ? undefined : next.sslPolicy,
    certificateArn: next.certificateArn === loaded.certificateArn ? undefined : next.certificateArn,
    importedCertificate: next.importedCertificate,
    mutualAuthentication: isSame(next.mutualAuthentication, loaded.mutualAuthentication)
      ? undefined
      : next.mutualAuthentication,
    alpnPolicy: next.alpnPolicy === loaded.alpnPolicy ? undefined : next.alpnPolicy,
  };
}
