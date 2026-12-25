import {
  type AccountTakeoverActionType,
  type AccountTakeoverEventActionType,
  type AccountTakeoverRiskConfigurationType,
  type CognitoIdentityProviderClient,
  type CompromisedCredentialsEventActionType,
  type CompromisedCredentialsRiskConfigurationType,
  DescribeRiskConfigurationCommand,
  DescribeUserPoolClientCommand,
  type EventFilterType,
  type NotifyConfigurationType,
  type NotifyEmailType,
  type RiskConfigurationType,
  type RiskExceptionConfigurationType,
  SetRiskConfigurationCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { applyListEdit, assertLoadedState } from '../../shared/loaded-state.js';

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

export interface CompromisedCredentials {
  action: CompromisedCredentialsEventActionType;
  /** Every event when the configuration has no filter. */
  events: EventFilterType[];
}

/** A setting is null while the risk configuration does not name it. */
export interface RiskSettings {
  compromisedCredentials: CompromisedCredentials | null;
  lowRisk: RiskResponse | null;
  mediumRisk: RiskResponse | null;
  highRisk: RiskResponse | null;
  notification: RiskNotification | null;
  /** CIDR ranges whose sign-ins are never evaluated, or always refused. */
  allowedIpRanges: string[];
  blockedIpRanges: string[];
}

/**
 * The settings that mean something only together. The response to a level may not be stricter than
 * the one to a higher level, and a level that notifies users needs the notification.
 */
const UNITS = [
  ['compromisedCredentials'],
  ['lowRisk', 'mediumRisk', 'highRisk', 'notification'],
] as const satisfies readonly (readonly (keyof RiskSettings)[])[];

/** A whole user pool, or one app client that has settings of its own. */
export interface RiskScope {
  userPoolId: string;
  clientId?: string;
}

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

function toCompromisedCredentials(
  compromised: CompromisedCredentialsRiskConfigurationType | undefined,
): CompromisedCredentials | null {
  const action = compromised?.Actions?.EventAction;
  if (!action) return null;
  const events = compromised.EventFilter ?? [];
  return { action, events: events.length > 0 ? events : [...COMPROMISED_CREDENTIALS_EVENTS] };
}

export function toRiskSettings(risk: RiskConfigurationType): RiskSettings {
  const takeover = risk.AccountTakeoverRiskConfiguration;
  return {
    compromisedCredentials: toCompromisedCredentials(risk.CompromisedCredentialsRiskConfiguration),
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

function changeCompromisedCredentials(
  current: CompromisedCredentialsRiskConfigurationType | undefined,
  { compromisedCredentials: changed }: Partial<RiskSettings>,
): CompromisedCredentialsRiskConfigurationType | undefined {
  if (changed === undefined) return current;
  return changed
    ? { EventFilter: changed.events, Actions: { EventAction: changed.action } }
    : undefined;
}

function changeAccountTakeover(
  current: AccountTakeoverRiskConfigurationType | undefined,
  { lowRisk, mediumRisk, highRisk, notification }: Partial<RiskSettings>,
): AccountTakeoverRiskConfigurationType | undefined {
  const isUnchanged = [lowRisk, mediumRisk, highRisk, notification].every(
    (setting) => setting === undefined,
  );
  if (isUnchanged) return current;
  const actions = {
    LowAction: lowRisk === undefined ? current?.Actions?.LowAction : toAction(lowRisk),
    MediumAction: mediumRisk === undefined ? current?.Actions?.MediumAction : toAction(mediumRisk),
    HighAction: highRisk === undefined ? current?.Actions?.HighAction : toAction(highRisk),
  };
  const notifyConfiguration =
    notification === undefined ? current?.NotifyConfiguration : toNotifyConfiguration(notification);
  const isEmpty = !notifyConfiguration && Object.values(actions).every((action) => !action);
  return isEmpty ? undefined : { Actions: actions, NotifyConfiguration: notifyConfiguration };
}

function changeIpRanges(
  current: RiskExceptionConfigurationType | undefined,
  changes: Partial<RiskSettings>,
  loaded: Partial<RiskSettings>,
): RiskExceptionConfigurationType | undefined {
  const { allowedIpRanges, blockedIpRanges } = changes;
  if (!allowedIpRanges && !blockedIpRanges) return current;
  const merge = (stored: string[] = [], opened = stored, desired = stored) =>
    applyListEdit(stored, opened, desired);
  const allowed = merge(current?.SkippedIPRangeList, loaded.allowedIpRanges, allowedIpRanges);
  const blocked = merge(current?.BlockedIPRangeList, loaded.blockedIpRanges, blockedIpRanges);
  if (allowed.length + blocked.length === 0) return undefined;
  return { SkippedIPRangeList: allowed, BlockedIPRangeList: blocked };
}

async function readRiskConfiguration(
  client: CognitoIdentityProviderClient,
  { userPoolId, clientId }: RiskScope,
): Promise<RiskConfigurationType | undefined> {
  const { RiskConfiguration: risk } = await client.send(
    new DescribeRiskConfigurationCommand({ UserPoolId: userPoolId, ClientId: clientId }),
  );
  return risk;
}

/** Null while the pool or the app client has no settings of its own. */
export async function getRiskSettings(
  client: CognitoIdentityProviderClient,
  scope: RiskScope,
): Promise<RiskSettings | null> {
  const risk = await readRiskConfiguration(client, scope);
  return risk ? toRiskSettings(risk) : null;
}

/**
 * Changes the given settings. SetRiskConfiguration clears each part that a request leaves out, so
 * the other parts go along as they are stored. `loaded` holds the settings that the form was
 * opened with: an IP range added elsewhere stays, and a unit that changed in any part is refused.
 */
export async function updateRiskSettings(
  client: CognitoIdentityProviderClient,
  scope: RiskScope,
  changes: Partial<RiskSettings>,
  loaded: Partial<RiskSettings> = {},
): Promise<void> {
  const risk = (await readRiskConfiguration(client, scope)) ?? {};
  const current = toRiskSettings(risk);
  for (const unit of UNITS) {
    if (unit.some((setting) => changes[setting] !== undefined)) {
      for (const setting of unit) {
        assertLoadedState('The risk responses', loaded[setting], current[setting]);
      }
    }
  }
  await client.send(
    new SetRiskConfigurationCommand({
      UserPoolId: scope.userPoolId,
      ClientId: scope.clientId,
      CompromisedCredentialsRiskConfiguration: changeCompromisedCredentials(
        risk.CompromisedCredentialsRiskConfiguration,
        changes,
      ),
      AccountTakeoverRiskConfiguration: changeAccountTakeover(
        risk.AccountTakeoverRiskConfiguration,
        changes,
      ),
      RiskExceptionConfiguration: changeIpRanges(risk.RiskExceptionConfiguration, changes, loaded),
    }),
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
