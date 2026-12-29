import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { CognitoContext } from '../cognito-context.js';
import { poolParamSchema } from '../cognito-params.js';
import { authenticationSchemas as schemas } from './authentication-schemas.js';
import {
  setInvitationMessage,
  setMfaMessage,
  setVerificationMessage,
} from './message-templates-service.js';
import {
  getMfaConfig,
  setEmailConfiguration,
  setPasskeyConfiguration,
  setPasswordPolicy,
} from './methods-service.js';
import {
  getSessionTracking,
  setAccountRecovery,
  setAcrConfiguration,
  setDeviceTracking,
  setMfa,
  setSessionTracking,
  setSignInFactors,
} from './sign-in-service.js';
import {
  addCustomAttributes,
  setAttributeVerification,
  setSelfRegistration,
} from './sign-up-service.js';
import { setSmsConfiguration } from './sms-service.js';

const HTTP_NO_CONTENT = 204;
const POOL_PATH = '/user-pools/:poolId';

/**
 * Authentication methods, sign-in, sign-up and message templates. Every section reads the pool
 * detail (GET /user-pools/:poolId) and saves through its own PUT, which changes only the
 * settings it is given. Paths are absolute under /api/cognito.
 */
export function createAuthenticationRoutes(context: CognitoContext): Hono {
  const param = validate('param', poolParamSchema);
  return new Hono()
    .get(`${POOL_PATH}/mfa-config`, param, async (c) =>
      c.json({ mfaConfig: await getMfaConfig(context.cognito(), c.req.valid('param').poolId) }),
    )
    .put(`${POOL_PATH}/email-configuration`, param, validate('json', schemas.email), async (c) => {
      const { loaded, ...settings } = c.req.valid('json');
      const { poolId } = c.req.valid('param');
      await setEmailConfiguration(context.cognito(), poolId, settings, loaded);
      return c.body(null, HTTP_NO_CONTENT);
    })
    .put(`${POOL_PATH}/sms-configuration`, param, validate('json', schemas.sms), async (c) => {
      const { loaded, ...settings } = c.req.valid('json');
      await setSmsConfiguration(context, c.req.valid('param').poolId, settings, loaded);
      return c.body(null, HTTP_NO_CONTENT);
    })
    .put(
      `${POOL_PATH}/password-policy`,
      param,
      validate('json', schemas.passwordPolicy),
      async (c) => {
        await setPasswordPolicy(
          context.cognito(),
          c.req.valid('param').poolId,
          c.req.valid('json'),
        );
        return c.body(null, HTTP_NO_CONTENT);
      },
    )
    .put(`${POOL_PATH}/passkey`, param, validate('json', schemas.passkey), async (c) => {
      await setPasskeyConfiguration(
        context.cognito(),
        c.req.valid('param').poolId,
        c.req.valid('json'),
      );
      return c.body(null, HTTP_NO_CONTENT);
    })
    .put(
      `${POOL_PATH}/sign-in-factors`,
      param,
      validate('json', schemas.signInFactors),
      async (c) => {
        const { allowedFirstAuthFactors, loaded } = c.req.valid('json');
        await setSignInFactors(
          context.cognito(),
          c.req.valid('param').poolId,
          allowedFirstAuthFactors,
          loaded,
        );
        return c.body(null, HTTP_NO_CONTENT);
      },
    )
    .put(`${POOL_PATH}/mfa`, param, validate('json', schemas.mfa), async (c) => {
      const { loaded, ...settings } = c.req.valid('json');
      await setMfa(context.cognito(), c.req.valid('param').poolId, settings, loaded);
      return c.body(null, HTTP_NO_CONTENT);
    })
    .put(
      `${POOL_PATH}/device-tracking`,
      param,
      validate('json', schemas.deviceTracking),
      async (c) => {
        await setDeviceTracking(
          context.cognito(),
          c.req.valid('param').poolId,
          c.req.valid('json'),
        );
        return c.body(null, HTTP_NO_CONTENT);
      },
    )
    .get(`${POOL_PATH}/session-tracking`, param, async (c) => {
      const { poolId } = c.req.valid('param');
      return c.json({ sessionTracking: await getSessionTracking(context.cognito(), poolId) });
    })
    .put(
      `${POOL_PATH}/session-tracking`,
      param,
      validate('json', schemas.sessionTracking),
      async (c) => {
        await setSessionTracking(
          context.cognito(),
          c.req.valid('param').poolId,
          c.req.valid('json'),
        );
        return c.body(null, HTTP_NO_CONTENT);
      },
    )
    .put(
      `${POOL_PATH}/account-recovery`,
      param,
      validate('json', schemas.accountRecovery),
      async (c) => {
        await setAccountRecovery(
          context.cognito(),
          c.req.valid('param').poolId,
          c.req.valid('json'),
        );
        return c.body(null, HTTP_NO_CONTENT);
      },
    )
    .put(`${POOL_PATH}/acr-configuration`, param, validate('json', schemas.acr), async (c) => {
      await setAcrConfiguration(
        context.cognito(),
        c.req.valid('param').poolId,
        c.req.valid('json').levels,
      );
      return c.body(null, HTTP_NO_CONTENT);
    })
    .put(
      `${POOL_PATH}/attribute-verification`,
      param,
      validate('json', schemas.attributeVerification),
      async (c) => {
        const { loaded, ...settings } = c.req.valid('json');
        await setAttributeVerification(
          context.cognito(),
          c.req.valid('param').poolId,
          settings,
          loaded,
        );
        return c.body(null, HTTP_NO_CONTENT);
      },
    )
    .post(
      `${POOL_PATH}/custom-attributes`,
      param,
      validate('json', schemas.customAttributes),
      async (c) => {
        await addCustomAttributes(
          context.cognito(),
          c.req.valid('param').poolId,
          c.req.valid('json').attributes,
        );
        return c.body(null, HTTP_NO_CONTENT);
      },
    )
    .put(
      `${POOL_PATH}/self-registration`,
      param,
      validate('json', schemas.selfRegistration),
      async (c) => {
        await setSelfRegistration(
          context.cognito(),
          c.req.valid('param').poolId,
          c.req.valid('json').enabled,
        );
        return c.body(null, HTTP_NO_CONTENT);
      },
    )
    .put(
      `${POOL_PATH}/message-templates/verification`,
      param,
      validate('json', schemas.verificationMessage),
      async (c) => {
        await setVerificationMessage(
          context.cognito(),
          c.req.valid('param').poolId,
          c.req.valid('json'),
        );
        return c.body(null, HTTP_NO_CONTENT);
      },
    )
    .put(
      `${POOL_PATH}/message-templates/invitation`,
      param,
      validate('json', schemas.invitationMessage),
      async (c) => {
        await setInvitationMessage(
          context.cognito(),
          c.req.valid('param').poolId,
          c.req.valid('json'),
        );
        return c.body(null, HTTP_NO_CONTENT);
      },
    )
    .put(
      `${POOL_PATH}/message-templates/mfa`,
      param,
      validate('json', schemas.mfaMessage),
      async (c) => {
        await setMfaMessage(
          context.cognito(),
          c.req.valid('param').poolId,
          c.req.valid('json').smsMessage,
        );
        return c.body(null, HTTP_NO_CONTENT);
      },
    );
}
