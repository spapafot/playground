import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { BedrockAreaRoutes } from '../bedrock-context.js';
import { saveTagsSchema } from '../shared/bedrock-tags.js';
import {
  createPromptSchema,
  createPromptVersionSchema,
  promptParamSchema,
  promptVersionParamSchema,
  updatePromptSchema,
} from './prompt-schemas.js';
import {
  createPrompt,
  createPromptVersion,
  deletePrompt,
  getPrompt,
  getPromptTags,
  listPrompts,
  listPromptVersions,
  setPromptTags,
  updatePrompt,
} from './prompts-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

/** Prompt Management. The test window runs a prompt through the playground's /runtime/converse. */
export const createPromptManagementRoutes: BedrockAreaRoutes = (context) => {
  const routes = new Hono();
  const promptParam = validate('param', promptParamSchema);
  const versionParam = validate('param', promptVersionParamSchema);

  routes.get('/prompts', async (c) => c.json({ prompts: await listPrompts(context) }));

  routes.post('/prompts', validate('json', createPromptSchema), async (c) =>
    c.json({ prompt: await createPrompt(context, c.req.valid('json')) }, HTTP_CREATED),
  );

  routes.get('/prompts/:id', promptParam, async (c) =>
    c.json({ prompt: await getPrompt(context, c.req.valid('param').id) }),
  );

  routes.patch('/prompts/:id', promptParam, validate('json', updatePromptSchema), async (c) =>
    c.json({ prompt: await updatePrompt(context, c.req.valid('param').id, c.req.valid('json')) }),
  );

  routes.delete('/prompts/:id', promptParam, async (c) => {
    await deletePrompt(context, c.req.valid('param').id);
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get('/prompts/:id/versions', promptParam, async (c) =>
    c.json({ versions: await listPromptVersions(context, c.req.valid('param').id) }),
  );

  routes.post(
    '/prompts/:id/versions',
    promptParam,
    validate('json', createPromptVersionSchema),
    async (c) => {
      const { id } = c.req.valid('param');
      const version = await createPromptVersion(context, id, c.req.valid('json').description);
      return c.json({ version }, HTTP_CREATED);
    },
  );

  routes.get('/prompts/:id/versions/:version', versionParam, async (c) => {
    const { id, version } = c.req.valid('param');
    return c.json({ prompt: await getPrompt(context, id, version) });
  });

  routes.delete('/prompts/:id/versions/:version', versionParam, async (c) => {
    const { id, version } = c.req.valid('param');
    await deletePrompt(context, id, version);
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get('/prompts/:id/tags', promptParam, async (c) =>
    c.json({ tags: await getPromptTags(context, c.req.valid('param').id) }),
  );

  routes.put('/prompts/:id/tags', promptParam, validate('json', saveTagsSchema), async (c) => {
    await setPromptTags(context, c.req.valid('param').id, c.req.valid('json'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  return routes;
};
