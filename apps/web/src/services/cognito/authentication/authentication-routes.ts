import { type ComponentType, lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { poolSectionRoute, poolSubRoute, routePoolId } from '../cognito-route-helpers';
import {
  AUTHENTICATION_EDIT_PAGES,
  type AuthenticationEditPage,
  authenticationPaths,
} from './authentication-paths';

const AuthenticationMethodsPage = lazy(async () => ({
  default: (await import('./methods/AuthenticationMethodsPage')).AuthenticationMethodsPage,
}));
const EditEmailPage = lazy(async () => ({
  default: (await import('./methods/EditEmailPage')).EditEmailPage,
}));
const EditSmsPage = lazy(async () => ({
  default: (await import('./methods/EditSmsPage')).EditSmsPage,
}));
const EditPasswordPolicyPage = lazy(async () => ({
  default: (await import('./methods/EditPasswordPolicyPage')).EditPasswordPolicyPage,
}));
const EditPasskeyPage = lazy(async () => ({
  default: (await import('./methods/EditPasskeyPage')).EditPasskeyPage,
}));
const SignInPage = lazy(async () => ({
  default: (await import('./sign-in/SignInPage')).SignInPage,
}));
const EditChoiceBasedSignInPage = lazy(async () => ({
  default: (await import('./sign-in/EditChoiceBasedSignInPage')).EditChoiceBasedSignInPage,
}));
const EditMfaPage = lazy(async () => ({
  default: (await import('./sign-in/EditMfaPage')).EditMfaPage,
}));
const EditDeviceTrackingPage = lazy(async () => ({
  default: (await import('./sign-in/EditDeviceTrackingPage')).EditDeviceTrackingPage,
}));
const EditSessionTrackingPage = lazy(async () => ({
  default: (await import('./sign-in/EditSessionTrackingPage')).EditSessionTrackingPage,
}));
const EditAccountRecoveryPage = lazy(async () => ({
  default: (await import('./sign-in/EditAccountRecoveryPage')).EditAccountRecoveryPage,
}));
const EditAcrPage = lazy(async () => ({
  default: (await import('./sign-in/EditAcrPage')).EditAcrPage,
}));
const SignUpPage = lazy(async () => ({
  default: (await import('./sign-up/SignUpPage')).SignUpPage,
}));
const EditAttributeVerificationPage = lazy(async () => ({
  default: (await import('./sign-up/EditAttributeVerificationPage')).EditAttributeVerificationPage,
}));
const AddCustomAttributesPage = lazy(async () => ({
  default: (await import('./sign-up/AddCustomAttributesPage')).AddCustomAttributesPage,
}));
const EditSelfRegistrationPage = lazy(async () => ({
  default: (await import('./sign-up/EditSelfRegistrationPage')).EditSelfRegistrationPage,
}));
const MessageTemplatesPage = lazy(async () => ({
  default: (await import('./message-templates/MessageTemplatesPage')).MessageTemplatesPage,
}));
const EditVerificationMessagePage = lazy(async () => ({
  default: (await import('./message-templates/EditMessageTemplatePages'))
    .EditVerificationMessagePage,
}));
const EditInvitationMessagePage = lazy(async () => ({
  default: (await import('./message-templates/EditMessageTemplatePages')).EditInvitationMessagePage,
}));
const EditMfaMessagePage = lazy(async () => ({
  default: (await import('./message-templates/EditMessageTemplatePages')).EditMfaMessagePage,
}));

const SECTION_TEXT = {
  authenticationMethods: 'Authentication methods',
  signIn: 'Sign-in',
  signUp: 'Sign-up',
  messageTemplates: 'Message templates',
} as const;

/** A full-page form below its section page, opened with the side navigation closed. */
function editRoute(
  page: AuthenticationEditPage,
  title: string,
  component: ComponentType,
): ServiceRoute {
  const { section } = AUTHENTICATION_EDIT_PAGES[page];
  return poolSubRoute({
    path: authenticationPaths.editPattern(page),
    section,
    sectionText: SECTION_TEXT[section],
    component,
    pageTitle: () => title,
    crumbs: (params) => [
      { text: title, href: authenticationPaths.edit(routePoolId(params), page) },
    ],
    closesNavigation: true,
  });
}

/** Authentication methods, sign-in, sign-up and message templates, each with its edit pages. */
export const authenticationRoutes: ServiceRoute[] = [
  editRoute('email', 'Edit email', EditEmailPage),
  editRoute('sms', 'Edit SMS configuration', EditSmsPage),
  editRoute('passwordPolicy', 'Edit password policy', EditPasswordPolicyPage),
  editRoute('passkey', 'Edit passkey', EditPasskeyPage),
  poolSectionRoute(
    'authenticationMethods',
    SECTION_TEXT.authenticationMethods,
    AuthenticationMethodsPage,
  ),
  editRoute(
    'choiceBasedSignIn',
    'Edit options for choice-based sign-in',
    EditChoiceBasedSignInPage,
  ),
  editRoute('mfa', 'Edit multi-factor authentication', EditMfaPage),
  editRoute('deviceTracking', 'Edit device tracking', EditDeviceTrackingPage),
  editRoute('sessionTracking', 'Edit session tracking', EditSessionTrackingPage),
  editRoute('accountRecovery', 'Edit user account recovery', EditAccountRecoveryPage),
  editRoute('acr', 'Edit ACR configuration', EditAcrPage),
  poolSectionRoute('signIn', SECTION_TEXT.signIn, SignInPage),
  editRoute(
    'attributeVerification',
    'Edit attribute verification and user account confirmation',
    EditAttributeVerificationPage,
  ),
  editRoute('customAttributes', 'Add custom attributes', AddCustomAttributesPage),
  editRoute('selfRegistration', 'Edit self-service sign-up', EditSelfRegistrationPage),
  poolSectionRoute('signUp', SECTION_TEXT.signUp, SignUpPage),
  editRoute('verificationMessage', 'Edit verification message', EditVerificationMessagePage),
  editRoute('invitationMessage', 'Edit invitation message', EditInvitationMessagePage),
  editRoute('mfaMessage', 'Edit MFA message', EditMfaMessagePage),
  poolSectionRoute('messageTemplates', SECTION_TEXT.messageTemplates, MessageTemplatesPage),
];
