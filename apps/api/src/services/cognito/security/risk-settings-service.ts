import {
  type AccountTakeoverActionType,
  type AccountTakeoverEventActionType,
  type CognitoIdentityProviderClient,
  type CompromisedCredentialsEventActionType,
  DescribeRiskConfigurationCommand,
  DescribeUserPoolClientCommand,
  type EventFilterType,
  type NotifyConfigurationType,
  type NotifyEmailType,
  type RiskConfigurationType,
  SetRiskConfigurationCommand,
  type SetRiskConfigurationCommandInput,
} from '@aws-sdk/client-cognito-identity-provider';
import { applyListEdit } from '../../shared/loaded-state.js';

export const COMPROMISED_CREDENTIALS_EVENTS = [
  'SIGN_IN',
  'SIGN_UP',
  'PASSWORD_CHANGE',
] as const satisfies readonly EventFilterType[];

/** What Cognito does with a sign-in of one risk level. */
export interface RiskResponse {
  action: AccountTakeoverEventActionType;
  notify: boolean;
}

export interface NotificationTemplate {
  subject: string;
  htmlBody: string | null;
  textBody: string | null;
}

/** The email that tells a user about a risky sign-in; a template that is null is Cognito's own. */
export interface RiskNotification {
  sourceArn: string;
  from: string | null;
  replyTo: string | null;
  blockEmail: NotificationTemplate | null;
  mfaEmail: NotificationTemplate | null;
  noActionEmail: NotificationTemplate | null;
}

/** A setting is null while the risk configuration does not name it. */
export interface RiskSettings {
  compromisedCredentialsAction: CompromisedCredentialsEventActionType | null;
  /** Every event when the configuration has no filter. */
  compromisedCredentialsEvents: EventFilterType[];
  lowRisk: RiskResponse | null;
  mediumRisk: RiskResponse | null;
  highRisk: RiskResponse | null;
  notification: RiskNotification | null;
  /** CIDR ranges whose sign-ins are never evaluated, or always refused. */
  allowedIpRanges: string[];
  blockedIpRanges: string[];
}

const LIST_SETTINGS = ['allowedIpRanges', 'blockedIpRanges'] as const;

/** The lists that a form was opened with, to tell what the user changed in them. */
export type LoadedRiskLists = Partial<Pick<RiskSettings, (typeof LIST_SETTINGS)[number]>>;

/** A whole user pool, or one app client that has settings of its own. */
export interface RiskScope {
  userPoolId: string;
  clientId?: string;
}

const NO_SETTINGS: RiskSettings = {
  compromisedCredentialsAction: null,
  compromisedCredentialsEvents: [...COMPROMISED_CREDENTIALS_EVENTS],
  lowRisk: null,
  mediumRisk: null,
  highRisk: null,
  notification: null,
  allowedIpRanges: [],
  blockedIpRanges: [],
};

function toRiskResponse(action: AccountTakeoverActionType | undefined): RiskResponse | null {
  if (!action?.EventAction) return null;
  return { action: action.EventAction, notify: action.Notify ?? false };
}

function toTemplate(email: NotifyEmailType | undefined): NotificationTemplate | null {
  if (!email) return null;
  return {
    subject: email.Subject ?? '',
    htmlBody: email.HtmlBody ?? null,
    textBody: email.TextBody ?? null,
  };
}

function toNotification(notify: NotifyConfigurationType | undefined): RiskNotification | null {
  if (!notify) return null;
  return {
    sourceArn: notify.SourceArn ?? '',
    from: notify.From ?? null,
    replyTo: notify.ReplyTo ?? null,
    blockEmail: toTemplate(notify.BlockEmail),
    mfaEmail: toTemplate(notify.MfaEmail),
    noActionEmail: toTemplate(notify.NoActionEmail),
  };
}

export function toRiskSettings(risk: RiskConfigurationType): RiskSettings {
  const compromised = risk.CompromisedCredentialsRiskConfiguration;
  const takeover = risk.AccountTakeoverRiskConfiguration;
  const events = compromised?.EventFilter ?? [];
  return {
    compromisedCredentialsAction: compromised?.Actions?.EventAction ?? null,
    compromisedCredentialsEvents:
      events.length > 0 ? events : NO_SETTINGS.compromisedCredentialsEvents,
    lowRisk: toRiskResponse(takeover?.Actions?.LowAction),
    mediumRisk: toRiskResponse(takeover?.Actions?.MediumAction),
    highRisk: toRiskResponse(takeover?.Actions?.HighAction),
    notification: toNotification(takeover?.NotifyConfiguration),
    allowedIpRanges: risk.RiskExceptionConfiguration?.SkippedIPRangeList ?? [],
    blockedIpRanges: risk.RiskExceptionConfiguration?.BlockedIPRangeList ?? [],
  };
}

function toAction(response: RiskResponse | null): AccountTakeoverActionType | undefined {
  return response ? { EventAction: response.action, Notify: response.notify } : undefined;
}

function toEmail(template: NotificationTemplate | null): NotifyEmailType | undefined {
  if (!template) return undefined;
  return {
    Subject: template.subject,
    HtmlBody: template.htmlBody ?? undefined,
    TextBody: template.textBody ?? undefined,
  };
}

function toNotifyConfiguration(
  notification: RiskNotification | null,
): NotifyConfigurationType | undefined {
  if (!notification) return undefined;
  return {
    SourceArn: notification.sourceArn,
    From: notification.from ?? undefined,
    ReplyTo: notification.replyTo ?? undefined,
    BlockEmail: toEmail(notification.blockEmail),
    MfaEmail: toEmail(notification.mfaEmail),
    NoActionEmail: toEmail(notification.noActionEmail),
  };
}

/** SetRiskConfiguration clears each part that the request leaves out, so a part without a setting is. */
export function toSetRiskConfigurationInput(
  { userPoolId, clientId }: RiskScope,
  settings: RiskSettings,
): SetRiskConfigurationCommandInput {
  const { lowRisk, mediumRisk, highRisk, notification } = settings;
  const hasTakeoverSettings = [lowRisk, mediumRisk, highRisk, notification].some(Boolean);
  const hasExceptions = settings.allowedIpRanges.length + settings.blockedIpRanges.length > 0;
  return {
    UserPoolId: userPoolId,
    ClientId: clientId,
    CompromisedCredentialsRiskConfiguration: settings.compromisedCredentialsAction
      ? {
          EventFilter: settings.compromisedCredentialsEvents,
          Actions: { EventAction: settings.compromisedCredentialsAction },
        }
      : undefined,
    AccountTakeoverRiskConfiguration: hasTakeoverSettings
      ? {
          Actions: {
            LowAction: toAction(lowRisk),
            MediumAction: toAction(mediumRisk),
            HighAction: toAction(highRisk),
          },
          NotifyConfiguration: toNotifyConfiguration(notification),
        }
      : undefined,
    RiskExceptionConfiguration: hasExceptions
      ? {
          SkippedIPRangeList: settings.allowedIpRanges,
          BlockedIPRangeList: settings.blockedIpRanges,
        }
      : undefined,
  };
}

/** Null while the pool or the app client has no settings of its own. */
export async function getRiskSettings(
  client: CognitoIdentityProviderClient,
  { userPoolId, clientId }: RiskScope,
): Promise<RiskSettings | null> {
  const { RiskConfiguration: risk } = await client.send(
    new DescribeRiskConfigurationCommand({ UserPoolId: userPoolId, ClientId: clientId }),
  );
  return risk ? toRiskSettings(risk) : null;
}

/** Changes the given settings and keeps the others, in the lists also what was added elsewhere. */
export async function updateRiskSettings(
  client: CognitoIdentityProviderClient,
  scope: RiskScope,
  changes: Partial<RiskSettings>,
  loaded: LoadedRiskLists = {},
): Promise<void> {
  const current = (await getRiskSettings(client, scope)) ?? NO_SETTINGS;
  const lists = LIST_SETTINGS.flatMap((name) => {
    const desired = changes[name];
    if (desired === undefined) return [];
    return [[name, applyListEdit(current[name], loaded[name] ?? current[name], desired)]];
  });
  await client.send(
    new SetRiskConfigurationCommand(
      toSetRiskConfigurationInput(scope, {
        ...current,
        ...changes,
        ...Object.fromEntries(lists),
      }),
    ),
  );
}

/** The app client then follows the settings of its user pool again. */
export async function clearClientRiskSettings(
  client: CognitoIdentityProviderClient,
  scope: Required<RiskScope>,
): Promise<void> {
  await client.send(
    new DescribeUserPoolClientCommand({ UserPoolId: scope.userPoolId, ClientId: scope.clientId }),
  );
  await client.send(
    new SetRiskConfigurationCommand({ UserPoolId: scope.userPoolId, ClientId: scope.clientId }),
  );
}
