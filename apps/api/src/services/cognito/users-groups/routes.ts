import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { CognitoContext } from '../cognito-context.js';
import { poolParamSchema, userPoolIdSchema } from '../cognito-params.js';
import {
  addUserToGroup,
  createGroup,
  deleteGroup,
  getGroup,
  listGroupMembers,
  listGroups,
  listGroupsForUser,
  removeUserFromGroup,
  updateGroup,
} from './groups-service.js';
import {
  createImportJob,
  createImportRole,
  getCsvHeader,
  listImportJobs,
  PASSWORD_HASHING_ALGORITHMS,
  startImportJob,
  stopImportJob,
} from './import-jobs-service.js';
import {
  EVENT_FEEDBACK_VALUES,
  listUserAuthEvents,
  setAuthEventFeedback,
} from './user-events-service.js';
import { USER_FILTER_PROPERTIES } from './user-filter.js';
import {
  confirmUser,
  createUser,
  deleteUser,
  forgetDevice,
  getUser,
  listUserDevices,
  listUserSessions,
  listUsers,
  resetUserPassword,
  revokeUserSession,
  setDeviceRemembered,
  setUserEnabled,
  setUserPassword,
  signOutUser,
  updateUserAttributes,
} from './users-service.js';

const HTTP_CREATED = 201;
const MAX_NAME_LENGTH = 128;
const MAX_FILTER_VALUE_LENGTH = 256;
const MAX_PASSWORD_LENGTH = 256;
const MAX_ATTRIBUTE_NAME_LENGTH = 32;
const MAX_ATTRIBUTE_VALUE_LENGTH = 2048;
const MAX_DESCRIPTION_LENGTH = 2048;
const MIN_ARN_LENGTH = 20;
const MAX_ARN_LENGTH = 2048;
const MAX_ROLE_NAME_LENGTH = 64;
const MAX_DEVICE_KEY_LENGTH = 55;
const MAX_EVENT_ID_LENGTH = 50;
/** The web reads the file into the JSON body, so the API keeps it well below AWS's own limit. */
export const MAX_IMPORT_CSV_BYTES = 5 * 1024 * 1024;

const USERS_PATH = '/user-pools/:poolId/users';
const USER_PATH = `${USERS_PATH}/:userName`;
const GROUPS_PATH = '/user-pools/:poolId/groups';
const GROUP_PATH = `${GROUPS_PATH}/:groupName`;
const IMPORT_JOBS_PATH = '/user-pools/:poolId/import-jobs';
const IMPORT_JOB_PATH = `${IMPORT_JOBS_PATH}/:jobId`;

/** Cognito's pattern for user and group names: letters, marks, symbols, numbers, punctuation. */
const COGNITO_NAME_PATTERN = /^[\p{L}\p{M}\p{S}\p{N}\p{P}]+$/u;
const JOB_NAME_PATTERN = /^[\w\s+=,.@-]+$/;
const JOB_ID_PATTERN = /^import-[0-9a-zA-Z-]+$/;
const DEVICE_KEY_PATTERN = /^[\w-]+_[0-9a-f-]+$/;
const SESSION_ID_PATTERN = /^(sso|tkn)[a-z0-9]{25}$/;
const EVENT_ID_PATTERN = /^[\w+-]+$/;
const ROLE_NAME_PATTERN = /^[\w+=,.@-]+$/;
const ARN_PATTERN = /^arn:[\w+=/,.@-]+:[\w+=/,.@-]+:[\w+=/,.@-]*:[0-9]+:[\w+=/,.@-]+$/;
/** The attribute every user keeps and nobody can change. */
const SUB_ATTRIBUTE = 'sub';

const userNameSchema = z.string().min(1).max(MAX_NAME_LENGTH);
const groupNameSchema = z
  .string()
  .min(1)
  .max(MAX_NAME_LENGTH)
  .regex(COGNITO_NAME_PATTERN, 'Use letters, numbers, symbols and punctuation, without spaces');
const roleArnSchema = z
  .string()
  .min(MIN_ARN_LENGTH)
  .max(MAX_ARN_LENGTH)
  .regex(ARN_PATTERN, 'Expected an IAM role ARN');

const userParamSchema = z.object({ poolId: userPoolIdSchema, userName: userNameSchema });
const groupParamSchema = z.object({ poolId: userPoolIdSchema, groupName: groupNameSchema });
const memberParamSchema = groupParamSchema.extend({ userName: userNameSchema });
const jobParamSchema = z.object({
  poolId: userPoolIdSchema,
  jobId: z.string().regex(JOB_ID_PATTERN, 'Expected an import job ID such as import-AbC123'),
});

const deviceParamSchema = userParamSchema.extend({
  deviceKey: z
    .string()
    .max(MAX_DEVICE_KEY_LENGTH)
    .regex(DEVICE_KEY_PATTERN, 'Expected a device key such as us-east-1_<id>'),
});
const sessionParamSchema = userParamSchema.extend({
  sessionId: z.string().regex(SESSION_ID_PATTERN, 'Expected a session ID such as tkn<id>'),
});
const deviceStatusSchema = z.object({ isRemembered: z.boolean() });
const authEventParamSchema = userParamSchema.extend({
  eventId: z.string().max(MAX_EVENT_ID_LENGTH).regex(EVENT_ID_PATTERN, 'Expected an event ID'),
});
const authEventsQuerySchema = z.object({ nextToken: z.string().min(1).optional() });
const eventFeedbackSchema = z.object({ feedback: z.enum(EVENT_FEEDBACK_VALUES) });

const listUsersQuerySchema = z.object({
  property: z.enum(USER_FILTER_PROPERTIES).optional(),
  value: z.string().max(MAX_FILTER_VALUE_LENGTH).optional(),
});

const createUserSchema = z
  .object({
    userName: userNameSchema,
    email: z.string().trim().min(1).max(MAX_ATTRIBUTE_VALUE_LENGTH).optional(),
    emailVerified: z.boolean().optional(),
    phoneNumber: z.string().trim().min(1).max(MAX_ATTRIBUTE_VALUE_LENGTH).optional(),
    phoneNumberVerified: z.boolean().optional(),
    invitation: z.enum(['NONE', 'EMAIL']),
    temporaryPassword: z.string().min(1).max(MAX_PASSWORD_LENGTH).optional(),
  })
  .refine((input) => input.invitation !== 'EMAIL' || input.email !== undefined, {
    message: 'An email invitation needs an email address',
    path: ['email'],
  });

const attributeNameSchema = z
  .string()
  .min(1)
  .max(MAX_ATTRIBUTE_NAME_LENGTH)
  .refine((name) => name !== SUB_ATTRIBUTE, 'The sub attribute cannot be changed');

const updateAttributesSchema = z.object({
  attributes: z.array(
    z.object({ name: attributeNameSchema, value: z.string().max(MAX_ATTRIBUTE_VALUE_LENGTH) }),
  ),
  removedAttributeNames: z.array(attributeNameSchema),
  // The email address and phone number that the form was opened with, with their verification
  loaded: z.array(z.object({ name: z.string(), value: z.string() })).optional(),
});

const setPasswordSchema = z.object({
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
  permanent: z.boolean(),
});

const precedenceSchema = z.number().int().min(0);

const createGroupSchema = z.object({
  groupName: groupNameSchema,
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  roleArn: roleArnSchema.optional(),
  precedence: precedenceSchema.optional(),
});

const updateGroupSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  roleArn: roleArnSchema.optional(),
  precedence: precedenceSchema.optional(),
});

const createImportJobSchema = z.object({
  jobName: z.string().trim().min(1).max(MAX_NAME_LENGTH).regex(JOB_NAME_PATTERN),
  cloudWatchLogsRoleArn: roleArnSchema,
  passwordHashingAlgorithm: z.enum(PASSWORD_HASHING_ALGORITHMS).optional(),
  csv: z
    .string()
    .min(1)
    .refine(
      (csv) => Buffer.byteLength(csv, 'utf8') <= MAX_IMPORT_CSV_BYTES,
      `The CSV file can be at most ${MAX_IMPORT_CSV_BYTES} bytes`,
    ),
});

const createImportRoleSchema = z.object({
  roleName: z.string().trim().min(1).max(MAX_ROLE_NAME_LENGTH).regex(ROLE_NAME_PATTERN),
});

function userRoutes(context: CognitoContext): Hono {
  const routes = new Hono();

  routes.get(
    USERS_PATH,
    validate('param', poolParamSchema),
    validate('query', listUsersQuerySchema),
    async (c) => {
      const { property, value } = c.req.valid('query');
      const filter = property && value ? { property, value } : undefined;
      const users = await listUsers(context.cognito(), c.req.valid('param').poolId, filter);
      return c.json({ users });
    },
  );

  routes.post(
    USERS_PATH,
    validate('param', poolParamSchema),
    validate('json', createUserSchema),
    async (c) => {
      const user = await createUser(
        context.cognito(),
        c.req.valid('param').poolId,
        c.req.valid('json'),
      );
      return c.json({ user }, HTTP_CREATED);
    },
  );

  routes.get(USER_PATH, validate('param', userParamSchema), async (c) => {
    const { poolId, userName } = c.req.valid('param');
    return c.json({ user: await getUser(context.cognito(), poolId, userName) });
  });

  routes.delete(USER_PATH, validate('param', userParamSchema), async (c) => {
    const { poolId, userName } = c.req.valid('param');
    await deleteUser(context.cognito(), poolId, userName);
    return c.body(null, 204);
  });

  routes.put(
    `${USER_PATH}/attributes`,
    validate('param', userParamSchema),
    validate('json', updateAttributesSchema),
    async (c) => {
      const { poolId, userName } = c.req.valid('param');
      const { loaded, ...changes } = c.req.valid('json');
      await updateUserAttributes(context.cognito(), poolId, userName, changes, loaded);
      return c.body(null, 204);
    },
  );

  const userActions = {
    disable: (poolId: string, userName: string) =>
      setUserEnabled(context.cognito(), poolId, userName, false),
    enable: (poolId: string, userName: string) =>
      setUserEnabled(context.cognito(), poolId, userName, true),
    'reset-password': (poolId: string, userName: string) =>
      resetUserPassword(context.cognito(), poolId, userName),
    confirm: (poolId: string, userName: string) => confirmUser(context.cognito(), poolId, userName),
    'global-sign-out': (poolId: string, userName: string) =>
      signOutUser(context.cognito(), poolId, userName),
  };
  for (const [action, run] of Object.entries(userActions)) {
    routes.post(`${USER_PATH}/${action}`, validate('param', userParamSchema), async (c) => {
      const { poolId, userName } = c.req.valid('param');
      await run(poolId, userName);
      return c.body(null, 204);
    });
  }

  routes.post(
    `${USER_PATH}/password`,
    validate('param', userParamSchema),
    validate('json', setPasswordSchema),
    async (c) => {
      const { poolId, userName } = c.req.valid('param');
      await setUserPassword(context.cognito(), poolId, userName, c.req.valid('json'));
      return c.body(null, 204);
    },
  );

  routes.get(`${USER_PATH}/groups`, validate('param', userParamSchema), async (c) => {
    const { poolId, userName } = c.req.valid('param');
    return c.json({ groups: await listGroupsForUser(context.cognito(), poolId, userName) });
  });

  routes.get(`${USER_PATH}/devices`, validate('param', userParamSchema), async (c) => {
    const { poolId, userName } = c.req.valid('param');
    return c.json({ devices: await listUserDevices(context.cognito(), poolId, userName) });
  });

  routes.get(`${USER_PATH}/sessions`, validate('param', userParamSchema), async (c) => {
    const { poolId, userName } = c.req.valid('param');
    return c.json({ sessions: await listUserSessions(context.cognito(), poolId, userName) });
  });

  routes.delete(
    `${USER_PATH}/sessions/:sessionId`,
    validate('param', sessionParamSchema),
    async (c) => {
      const { poolId, userName, sessionId } = c.req.valid('param');
      await revokeUserSession(context.cognito(), poolId, userName, sessionId);
      return c.body(null, 204);
    },
  );

  routes.put(
    `${USER_PATH}/devices/:deviceKey`,
    validate('param', deviceParamSchema),
    validate('json', deviceStatusSchema),
    async (c) => {
      const { poolId, userName, deviceKey } = c.req.valid('param');
      const { isRemembered } = c.req.valid('json');
      await setDeviceRemembered(context.cognito(), poolId, userName, deviceKey, isRemembered);
      return c.body(null, 204);
    },
  );

  routes.delete(
    `${USER_PATH}/devices/:deviceKey`,
    validate('param', deviceParamSchema),
    async (c) => {
      const { poolId, userName, deviceKey } = c.req.valid('param');
      await forgetDevice(context.cognito(), poolId, userName, deviceKey);
      return c.body(null, 204);
    },
  );

  routes.get(
    `${USER_PATH}/auth-events`,
    validate('param', userParamSchema),
    validate('query', authEventsQuerySchema),
    async (c) => {
      const { poolId, userName } = c.req.valid('param');
      const { nextToken } = c.req.valid('query');
      return c.json(await listUserAuthEvents(context.cognito(), poolId, userName, nextToken));
    },
  );

  routes.put(
    `${USER_PATH}/auth-events/:eventId/feedback`,
    validate('param', authEventParamSchema),
    validate('json', eventFeedbackSchema),
    async (c) => {
      const { poolId, userName, eventId } = c.req.valid('param');
      const { feedback } = c.req.valid('json');
      await setAuthEventFeedback(context.cognito(), poolId, userName, eventId, feedback);
      return c.body(null, 204);
    },
  );

  return routes;
}

function groupRoutes(context: CognitoContext): Hono {
  const routes = new Hono();

  routes.get(GROUPS_PATH, validate('param', poolParamSchema), async (c) =>
    c.json({ groups: await listGroups(context.cognito(), c.req.valid('param').poolId) }),
  );

  routes.post(
    GROUPS_PATH,
    validate('param', poolParamSchema),
    validate('json', createGroupSchema),
    async (c) => {
      const group = await createGroup(
        context.cognito(),
        c.req.valid('param').poolId,
        c.req.valid('json'),
      );
      return c.json({ group }, HTTP_CREATED);
    },
  );

  routes.get(GROUP_PATH, validate('param', groupParamSchema), async (c) => {
    const { poolId, groupName } = c.req.valid('param');
    return c.json({ group: await getGroup(context.cognito(), poolId, groupName) });
  });

  routes.put(
    GROUP_PATH,
    validate('param', groupParamSchema),
    validate('json', updateGroupSchema),
    async (c) => {
      const { poolId, groupName } = c.req.valid('param');
      const group = await updateGroup(context.cognito(), poolId, groupName, c.req.valid('json'));
      return c.json({ group });
    },
  );

  routes.delete(GROUP_PATH, validate('param', groupParamSchema), async (c) => {
    const { poolId, groupName } = c.req.valid('param');
    await deleteGroup(context.cognito(), poolId, groupName);
    return c.body(null, 204);
  });

  routes.get(`${GROUP_PATH}/members`, validate('param', groupParamSchema), async (c) => {
    const { poolId, groupName } = c.req.valid('param');
    return c.json({ users: await listGroupMembers(context.cognito(), poolId, groupName) });
  });

  routes.put(`${GROUP_PATH}/members/:userName`, validate('param', memberParamSchema), async (c) => {
    const { poolId, groupName, userName } = c.req.valid('param');
    await addUserToGroup(context.cognito(), poolId, groupName, userName);
    return c.body(null, 204);
  });

  routes.delete(
    `${GROUP_PATH}/members/:userName`,
    validate('param', memberParamSchema),
    async (c) => {
      const { poolId, groupName, userName } = c.req.valid('param');
      await removeUserFromGroup(context.cognito(), poolId, groupName, userName);
      return c.body(null, 204);
    },
  );

  return routes;
}

function importRoutes(context: CognitoContext): Hono {
  const routes = new Hono();

  routes.get(IMPORT_JOBS_PATH, validate('param', poolParamSchema), async (c) =>
    c.json({ importJobs: await listImportJobs(context.cognito(), c.req.valid('param').poolId) }),
  );

  routes.post(
    IMPORT_JOBS_PATH,
    validate('param', poolParamSchema),
    validate('json', createImportJobSchema),
    async (c) => {
      const importJob = await createImportJob(
        {
          cognito: context.cognito(),
          http: context.emulatorHttp(),
          emulatorEndpoint: context.emulatorEndpoint,
        },
        c.req.valid('param').poolId,
        c.req.valid('json'),
      );
      return c.json({ importJob }, HTTP_CREATED);
    },
  );

  routes.post(`${IMPORT_JOB_PATH}/start`, validate('param', jobParamSchema), async (c) => {
    const { poolId, jobId } = c.req.valid('param');
    return c.json({ importJob: await startImportJob(context.cognito(), poolId, jobId) });
  });

  routes.post(`${IMPORT_JOB_PATH}/stop`, validate('param', jobParamSchema), async (c) => {
    const { poolId, jobId } = c.req.valid('param');
    return c.json({ importJob: await stopImportJob(context.cognito(), poolId, jobId) });
  });

  routes.get('/user-pools/:poolId/csv-header', validate('param', poolParamSchema), async (c) =>
    c.json({ csvHeader: await getCsvHeader(context.cognito(), c.req.valid('param').poolId) }),
  );

  routes.post(
    '/user-pools/:poolId/import-roles',
    validate('param', poolParamSchema),
    validate('json', createImportRoleSchema),
    async (c) => {
      const role = await createImportRole(context.iam(), c.req.valid('json').roleName);
      return c.json({ role }, HTTP_CREATED);
    },
  );

  return routes;
}

/** Routes for users, user import jobs and groups. Paths are absolute under /api/cognito. */
export function createUsersGroupsRoutes(context: CognitoContext): Hono {
  const routes = new Hono();
  routes.route('/', userRoutes(context));
  routes.route('/', groupRoutes(context));
  routes.route('/', importRoutes(context));
  return routes;
}
