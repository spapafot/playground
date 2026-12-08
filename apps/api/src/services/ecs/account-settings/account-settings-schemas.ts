import { z } from 'zod';

const onOffValue = z.enum(['enabled', 'disabled']);

/**
 * The settings of the console's Account settings page that the emulator lets the caller change,
 * with the values Playground sends. guardDutyActivate is read-only (AWS manages it).
 */
const settingChangeSchema = z.discriminatedUnion('name', [
  z.object({ name: z.literal('awsvpcTrunking'), value: onOffValue }),
  z.object({
    name: z.literal('containerInsights'),
    value: z.enum(['enhanced', 'enabled', 'disabled']),
  }),
  z.object({ name: z.literal('tagResourceAuthorization'), value: onOffValue }),
  z.object({
    name: z.literal('defaultLogDriverMode'),
    value: z.enum(['blocking', 'non-blocking']),
  }),
  z.object({ name: z.literal('fargateTaskRetirementWaitPeriod'), value: z.enum(['0', '7', '14']) }),
  z.object({ name: z.literal('fargateEventWindows'), value: onOffValue }),
]);

export const updateAccountSettingsSchema = z.object({
  settings: z.array(settingChangeSchema).min(1),
});

export const settingNameParamSchema = z.object({
  name: z.enum([
    'awsvpcTrunking',
    'containerInsights',
    'tagResourceAuthorization',
    'defaultLogDriverMode',
    'fargateTaskRetirementWaitPeriod',
    'fargateEventWindows',
  ]),
});
