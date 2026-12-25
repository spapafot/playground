import { isIP } from 'node:net';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { listWebAcls } from '../../ec2/load-balancers/web-acls.js';
import type { CognitoContext } from '../cognito-context.js';
import { appClientIdSchema, poolParamSchema } from '../cognito-params.js';
import {
  getPoolWebAcl,
  setEncryptionKey,
  setPoolWebAcl,
  setThreatProtectionModes,
} from './pool-security-service.js';
import {
  clearClientRiskSettings,
  COMPROMISED_CREDENTIALS_EVENTS,
  getRiskSettings,
  updateRiskSettings,
} from './risk-settings-service.js';
import {
  getUserActivityLogDestination,
  setUserActivityLogDestination,
} from './user-activity-logs-service.js';

const HTTP_NO_CONTENT = 204;
const POOL_PATH = '/user-pools/:poolId';
const ACTIVITY_LOGS_PATH = `${POOL_PATH}/user-activity-logs`;
const POOL_RISK_PATH = `${POOL_PATH}/risk-settings`;
const CLIENT_RISK_PATH = `${POOL_PATH}/app-clients/:clientId/risk-settings`;

const MAX_IP_RANGES = 200;
const MAX_IPV4_PREFIX = 32;
const MAX_IPV6_PREFIX = 128;
const MAX_ARN_LENGTH = 2048;
const MAX_ADDRESS_LENGTH = 131_072;
const MAX_SUBJECT_LENGTH = 140;
const MIN_BODY_LENGTH = 6;
const MAX_BODY_LENGTH = 20_000;

function arnSchema(service: string, example: string) {
  return z
    .string()
    .max(MAX_ARN_LENGTH)
    .regex(
      new RegExp(`^arn:[^:]+:${service}:[^:]*:[^:]*:\\S+$`),
      `Expected an ARN such as ${example}`,
    );
}

/** Cognito takes text that is no address range and then never matches it. */
function isIpRange(range: string): boolean {
  const [address = '', prefix = '', ...rest] = range.split('/');
  const version = isIP(address);
  if (version === 0 || rest.length > 0 || !/^\d{1,3}$/.test(prefix)) return false;
  return Number(prefix) <= (version === 4 ? MAX_IPV4_PREFIX : MAX_IPV6_PREFIX);
}

const riskResponseSchema = z
  .object({
    action: z.enum(['BLOCK', 'MFA_IF_CONFIGURED', 'MFA_REQUIRED', 'NO_ACTION']),
    notify: z.boolean(),
  })
  .nullable();

const bodySchema = z.string().min(MIN_BODY_LENGTH).max(MAX_BODY_LENGTH).nullable();
const templateSchema = z
  .object({
    subject: z.string().min(1).max(MAX_SUBJECT_LENGTH),
    htmlBody: bodySchema,
    textBody: bodySchema,
  })
  .nullable();

const notificationSchema = z
  .object({
    sourceArn: arnSchema('ses', 'arn:aws:ses:<region>:<account id>:identity/<identity>'),
    from: z.string().min(1).max(MAX_ADDRESS_LENGTH).nullable(),
    replyTo: z.string().min(1).max(MAX_ADDRESS_LENGTH).nullable(),
    blockEmail: templateSchema,
    mfaEmail: templateSchema,
    noActionEmail: templateSchema,
  })
  .nullable();

const ipRangesSchema = z.array(z.string()).max(MAX_IP_RANGES);

const riskSettingsSchema = z
  .object({
    compromisedCredentials: z
      .object({
        action: z.enum(['BLOCK', 'NO_ACTION']),
        events: z.array(z.enum(COMPROMISED_CREDENTIALS_EVENTS)).min(1),
      })
      .nullable(),
    lowRisk: riskResponseSchema,
    mediumRisk: riskResponseSchema,
    highRisk: riskResponseSchema,
    notification: notificationSchema,
    allowedIpRanges: ipRangesSchema,
    blockedIpRanges: ipRangesSchema,
  })
  .partial();

const riskChangesSchema = riskSettingsSchema
  .extend({
    // The settings that the form was opened with
    loaded: riskSettingsSchema.optional(),
  })
  .superRefine((changes, context) => {
    for (const list of ['allowedIpRanges', 'blockedIpRanges'] as const) {
      // A range that is stored already stays, whatever it looks like
      const stored = changes.loaded?.[list] ?? [];
      const invalid = changes[list]?.find((range) => !stored.includes(range) && !isIpRange(range));
      if (invalid !== undefined) {
        context.addIssue({
          code: 'custom',
          path: [list],
          message: `"${invalid}" is not a range in CIDR notation, such as 192.0.2.0/24.`,
        });
      }
    }
  });

const modesSchema = z
  .object({
    standardAuthMode: z.enum(['OFF', 'AUDIT', 'ENFORCED']),
    customAuthMode: z.enum(['AUDIT', 'ENFORCED']),
  })
  .partial();

const logDestinationSchema = z.object({
  destination: z
    .discriminatedUnion('type', [
      z.object({
        type: z.literal('LOG_GROUP'),
        arn: arnSchema('logs', 'arn:aws:logs:<region>:<account id>:log-group:<name>'),
      }),
      z.object({ type: z.literal('S3_BUCKET'), arn: arnSchema('s3', 'arn:aws:s3:::<bucket>') }),
      z.object({
        type: z.literal('FIREHOSE_STREAM'),
        arn: arnSchema('firehose', 'arn:aws:firehose:<region>:<account id>:deliverystream/<name>'),
      }),
    ])
    .nullable(),
});

const encryptionSchema = z.discriminatedUnion('keyType', [
  z.object({ keyType: z.literal('AWS_OWNED_KEY') }),
  z.object({
    keyType: z.literal('CUSTOMER_MANAGED_KEY'),
    kmsKeyArn: arnSchema('kms', 'arn:aws:kms:<region>:<account id>:key/<key id>'),
  }),
]);

const webAclSchema = z.object({
  webAclArn: arnSchema(
    'wafv2',
    'arn:aws:wafv2:<region>:<account id>:regional/webacl/<name>/<id>',
  ).nullable(),
});

const clientParamSchema = poolParamSchema.extend({ clientId: appClientIdSchema });

/** AWS WAF, threat protection, log streaming and the encryption key of a user pool. */
export function createSecurityRoutes(context: CognitoContext): Hono {
  const param = validate('param', poolParamSchema);
  const clientParam = validate('param', clientParamSchema);
  const webAclClients = () => ({ cognito: context.cognito(), wafv2: context.wafv2() });
  return new Hono()
    .get('/web-acls', async (c) => c.json({ webAcls: await listWebAcls(context.wafv2()) }))
    .get(`${POOL_PATH}/web-acl`, param, async (c) =>
      c.json({ webAcl: await getPoolWebAcl(webAclClients(), c.req.valid('param').poolId) }),
    )
    .put(`${POOL_PATH}/web-acl`, param, validate('json', webAclSchema), async (c) => {
      const { webAclArn } = c.req.valid('json');
      await setPoolWebAcl(webAclClients(), c.req.valid('param').poolId, webAclArn);
      return c.body(null, HTTP_NO_CONTENT);
    })
    .put(`${POOL_PATH}/threat-protection`, param, validate('json', modesSchema), async (c) => {
      await setThreatProtectionModes(
        context.cognito(),
        c.req.valid('param').poolId,
        c.req.valid('json'),
      );
      return c.body(null, HTTP_NO_CONTENT);
    })
    .get(POOL_RISK_PATH, param, async (c) =>
      c.json({
        riskSettings: await getRiskSettings(context.cognito(), {
          userPoolId: c.req.valid('param').poolId,
        }),
      }),
    )
    .patch(POOL_RISK_PATH, param, validate('json', riskChangesSchema), async (c) => {
      const { loaded, ...changes } = c.req.valid('json');
      const scope = { userPoolId: c.req.valid('param').poolId };
      await updateRiskSettings(context.cognito(), scope, changes, loaded);
      return c.body(null, HTTP_NO_CONTENT);
    })
    .get(CLIENT_RISK_PATH, clientParam, async (c) => {
      const { poolId, clientId } = c.req.valid('param');
      const scope = { userPoolId: poolId, clientId };
      return c.json({ riskSettings: await getRiskSettings(context.cognito(), scope) });
    })
    .patch(CLIENT_RISK_PATH, clientParam, validate('json', riskChangesSchema), async (c) => {
      const { poolId, clientId } = c.req.valid('param');
      const { loaded, ...changes } = c.req.valid('json');
      const scope = { userPoolId: poolId, clientId };
      await updateRiskSettings(context.cognito(), scope, changes, loaded);
      return c.body(null, HTTP_NO_CONTENT);
    })
    .delete(CLIENT_RISK_PATH, clientParam, async (c) => {
      const { poolId, clientId } = c.req.valid('param');
      await clearClientRiskSettings(context.cognito(), { userPoolId: poolId, clientId });
      return c.body(null, HTTP_NO_CONTENT);
    })
    .get(ACTIVITY_LOGS_PATH, param, async (c) => {
      const { poolId } = c.req.valid('param');
      const destination = await getUserActivityLogDestination(context.cognito(), poolId);
      return c.json({ userActivityLogs: { destination } });
    })
    .put(ACTIVITY_LOGS_PATH, param, validate('json', logDestinationSchema), async (c) => {
      const { poolId } = c.req.valid('param');
      const { destination } = c.req.valid('json');
      await setUserActivityLogDestination(context.cognito(), poolId, destination);
      return c.body(null, HTTP_NO_CONTENT);
    })
    .put(`${POOL_PATH}/encryption`, param, validate('json', encryptionSchema), async (c) => {
      const { poolId } = c.req.valid('param');
      await setEncryptionKey(context.cognito(), poolId, c.req.valid('json'));
      return c.body(null, HTTP_NO_CONTENT);
    });
}
