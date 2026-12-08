import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { EcsContext } from '../ecs-context.js';
import { settingNameParamSchema, updateAccountSettingsSchema } from './account-settings-schemas.js';
import {
  getAccountSettings,
  resetAccountSetting,
  updateAccountSettings,
} from './account-settings-service.js';

/** Account settings (/account-settings): the caller's effective values and changes to them. */
export function createAccountSettingsRoutes(context: EcsContext): Hono {
  return new Hono()
    .get('/account-settings', async (c) =>
      c.json({ accountSettings: await getAccountSettings(context) }),
    )
    .put('/account-settings', validate('json', updateAccountSettingsSchema), async (c) => {
      await updateAccountSettings(context, c.req.valid('json').settings);
      return c.body(null, 204);
    })
    .delete('/account-settings/:name', validate('param', settingNameParamSchema), async (c) => {
      await resetAccountSetting(context, c.req.valid('param').name);
      return c.body(null, 204);
    });
}
