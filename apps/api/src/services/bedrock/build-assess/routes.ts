import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { BedrockAreaRoutes } from '../bedrock-context.js';
import {
  getDataAutomationTags,
  saveDataAutomationTags,
  saveTagsSchema,
} from '../shared/bedrock-tags.js';
import {
  BLUEPRINT_STAGES,
  BLUEPRINT_TYPES,
  copyBlueprintStage,
  createBlueprint,
  createBlueprintVersion,
  deleteBlueprint,
  deleteBlueprintVersion,
  getBlueprint,
  listBlueprints,
  listBlueprintVersions,
  updateBlueprintSchema,
} from './blueprints-service.js';
import { createEvaluationRoutes } from './evaluation-routes.js';
import {
  addBlueprintsToProject,
  createProject,
  deleteProject,
  getProject,
  listProjects,
  updateProject,
} from './projects-service.js';
import {
  AUDIO_EXTRACTION_CATEGORIES,
  AUDIO_GENERATIVE_FIELDS,
  DOCUMENT_GRANULARITIES,
  DOCUMENT_TEXT_FORMATS,
  IMAGE_EXTRACTION_CATEGORIES,
  IMAGE_GENERATIVE_FIELDS,
  VIDEO_EXTRACTION_CATEGORIES,
  VIDEO_GENERATIVE_FIELDS,
} from './standard-output.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_DATA_AUTOMATION_NAME_LENGTH = 128;
const MAX_PROJECT_DESCRIPTION_LENGTH = 300;
const MAX_SCHEMA_LENGTH = 100_000;
const MAX_ARN_LENGTH = 2048;
const MAX_PROJECT_BLUEPRINTS = 40;

// Bedrock Data Automation's pattern for project and blueprint names
const DATA_AUTOMATION_NAME_PATTERN = /^[a-zA-Z0-9-_]+$/;
const VERSION_PATTERN = /^[0-9]+$/;

const dataAutomationNameSchema = z
  .string()
  .min(1)
  .max(MAX_DATA_AUTOMATION_NAME_LENGTH)
  .regex(DATA_AUTOMATION_NAME_PATTERN, 'Use letters, numbers, hyphens and underscores');

const arnSchema = z.string().min(1).max(MAX_ARN_LENGTH).startsWith('arn:', 'Expected an ARN');

const standardOutputSchema = z.object({
  document: z.object({
    granularity: z.array(z.enum(DOCUMENT_GRANULARITIES)),
    boundingBox: z.boolean(),
    generativeSummary: z.boolean(),
    textFormats: z.array(z.enum(DOCUMENT_TEXT_FORMATS)),
    additionalFileFormat: z.boolean(),
  }),
  image: z.object({
    extractionCategories: z.array(z.enum(IMAGE_EXTRACTION_CATEGORIES)),
    boundingBox: z.boolean(),
    generativeFields: z.array(z.enum(IMAGE_GENERATIVE_FIELDS)),
  }),
  video: z.object({
    extractionCategories: z.array(z.enum(VIDEO_EXTRACTION_CATEGORIES)),
    boundingBox: z.boolean(),
    generativeFields: z.array(z.enum(VIDEO_GENERATIVE_FIELDS)),
  }),
  audio: z.object({
    extractionCategories: z.array(z.enum(AUDIO_EXTRACTION_CATEGORIES)),
    speakerLabeling: z.boolean(),
    channelLabeling: z.boolean(),
    generativeFields: z.array(z.enum(AUDIO_GENERATIVE_FIELDS)),
  }),
});

const projectSchema = z.object({
  description: z.string().max(MAX_PROJECT_DESCRIPTION_LENGTH).optional(),
  standardOutput: standardOutputSchema,
  blueprintArns: z.array(arnSchema).max(MAX_PROJECT_BLUEPRINTS).default([]),
});

const createProjectSchema = projectSchema.extend({ name: dataAutomationNameSchema });

/** A field that is left out stays as it is; an empty description removes it. */
const updateProjectSchema = z
  .object({
    description: z.string().max(MAX_PROJECT_DESCRIPTION_LENGTH),
    standardOutput: standardOutputSchema,
    blueprintArns: z.array(arnSchema).max(MAX_PROJECT_BLUEPRINTS),
    loaded: z
      .object({ standardOutput: standardOutputSchema, blueprintArns: z.array(z.string()) })
      .partial(),
  })
  .partial();

const addBlueprintsSchema = z.object({
  blueprintArns: z.array(arnSchema).min(1).max(MAX_PROJECT_BLUEPRINTS),
});

const schemaTextSchema = z.string().min(1).max(MAX_SCHEMA_LENGTH);

const createBlueprintSchema = z.object({
  name: dataAutomationNameSchema,
  type: z.enum(BLUEPRINT_TYPES),
  schema: schemaTextSchema,
});

const blueprintStageSchema = z.enum(BLUEPRINT_STAGES);

const blueprintSchemaUpdateSchema = z.object({
  stage: blueprintStageSchema,
  schema: schemaTextSchema,
  loaded: z.string().optional(),
});

const stageContentSchema = z.object({ schema: z.string(), kmsKeyId: z.string().nullable() });

const copyStageSchema = z
  .object({
    sourceStage: blueprintStageSchema,
    targetStage: blueprintStageSchema,
    loaded: z
      .object({ source: stageContentSchema, target: stageContentSchema.nullable() })
      .optional(),
  })
  .refine(({ sourceStage, targetStage }) => sourceStage !== targetStage, {
    message: 'Copy to the other stage',
    path: ['targetStage'],
  });

const createVersionSchema = z.object({ stage: blueprintStageSchema });

/** The Data Automation resources that take tags, by the segment of their routes. */
const TAGGED_RESOURCES = ['projects', 'blueprints'] as const;

const versionParamSchema = z.object({
  arn: z.string().min(1),
  version: z.string().regex(VERSION_PATTERN, 'Expected a version number'),
});

/**
 * Data Automation projects and blueprints, and model evaluation jobs. ARNs travel as one
 * URL-encoded path segment; Hono decodes them.
 */
export const createBuildAssessRoutes: BedrockAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/data-automation/projects', async (c) =>
    c.json({ projects: await listProjects(context) }),
  );
  routes.post('/data-automation/projects', validate('json', createProjectSchema), async (c) => {
    const project = await createProject(context, c.req.valid('json'));
    return c.json({ project }, HTTP_CREATED);
  });
  routes.get('/data-automation/projects/:arn', async (c) =>
    c.json({ project: await getProject(context, c.req.param('arn')) }),
  );
  routes.patch('/data-automation/projects/:arn', validate('json', updateProjectSchema), async (c) =>
    c.json({ project: await updateProject(context, c.req.param('arn'), c.req.valid('json')) }),
  );
  routes.delete('/data-automation/projects/:arn', async (c) => {
    await deleteProject(context, c.req.param('arn'));
    return c.body(null, HTTP_NO_CONTENT);
  });
  routes.post(
    '/data-automation/projects/:arn/blueprints',
    validate('json', addBlueprintsSchema),
    async (c) => {
      await addBlueprintsToProject(context, c.req.param('arn'), c.req.valid('json').blueprintArns);
      return c.body(null, HTTP_NO_CONTENT);
    },
  );

  routes.get('/data-automation/blueprints', async (c) =>
    c.json({ blueprints: await listBlueprints(context) }),
  );
  routes.post('/data-automation/blueprints', validate('json', createBlueprintSchema), async (c) => {
    const blueprint = await createBlueprint(context, c.req.valid('json'));
    return c.json({ blueprint }, HTTP_CREATED);
  });
  routes.get('/data-automation/blueprints/:arn', async (c) =>
    c.json({ blueprint: await getBlueprint(context, c.req.param('arn')) }),
  );
  routes.put(
    '/data-automation/blueprints/:arn',
    validate('json', blueprintSchemaUpdateSchema),
    async (c) =>
      c.json({
        blueprint: await updateBlueprintSchema(context, c.req.param('arn'), c.req.valid('json')),
      }),
  );
  routes.delete('/data-automation/blueprints/:arn', async (c) => {
    await deleteBlueprint(context, c.req.param('arn'));
    return c.body(null, HTTP_NO_CONTENT);
  });
  routes.get('/data-automation/blueprints/:arn/versions', async (c) =>
    c.json({ versions: await listBlueprintVersions(context, c.req.param('arn')) }),
  );
  routes.post(
    '/data-automation/blueprints/:arn/versions',
    validate('json', createVersionSchema),
    async (c) => {
      const { stage } = c.req.valid('json');
      const version = await createBlueprintVersion(context, c.req.param('arn'), stage);
      return c.json({ version }, HTTP_CREATED);
    },
  );
  routes.post(
    '/data-automation/blueprints/:arn/stage-copies',
    validate('json', copyStageSchema),
    async (c) =>
      c.json({
        blueprint: await copyBlueprintStage(context, c.req.param('arn'), c.req.valid('json')),
      }),
  );
  routes.delete(
    '/data-automation/blueprints/:arn/versions/:version',
    validate('param', versionParamSchema),
    async (c) => {
      const { arn, version } = c.req.valid('param');
      await deleteBlueprintVersion(context, arn, version);
      return c.body(null, HTTP_NO_CONTENT);
    },
  );

  for (const resource of TAGGED_RESOURCES) {
    const path = `/data-automation/${resource}/:arn/tags` as const;
    routes.get(path, async (c) =>
      c.json({ tags: await getDataAutomationTags(context.dataAutomation(), c.req.param('arn')) }),
    );
    routes.put(path, validate('json', saveTagsSchema), async (c) => {
      const input = c.req.valid('json');
      await saveDataAutomationTags(context.dataAutomation(), c.req.param('arn'), input);
      return c.body(null, HTTP_NO_CONTENT);
    });
  }

  routes.route('/', createEvaluationRoutes(context));

  return routes;
};
