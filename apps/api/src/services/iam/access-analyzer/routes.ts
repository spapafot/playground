import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { IamContext } from '../iam-context.js';
import {
  applyArchiveRule,
  createArchiveRule,
  createExternalAccessAnalyzer,
  CRITERION_OPERATORS,
  deleteAccountAnalyzer,
  deleteArchiveRule,
  EXTERNAL_ACCESS_TYPES,
  FINDING_STATUSES,
  getAnalyzer,
  getArchiveRule,
  getFinding,
  listAccountAnalyzers,
  listArchiveRules,
  listFindings,
  rescanFinding,
  setAnalyzerTags,
  updateArchiveRule,
} from './access-analyzer-service.js';

/** Access Analyzer's pattern for analyzer and archive rule names. */
const NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]*$/;
const MAX_NAME_LENGTH = 255;
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_CRITERIA = 20;
/** The finding properties of an external access finding that an archive rule can match. */
export const ARCHIVE_RULE_KEYS = [
  'resourceType',
  'resource',
  'resourceOwnerAccount',
  'isPublic',
  'principal.AWS',
  'principal.Federated',
  'principal.CanonicalUser',
  'error',
] as const;

const nameSchema = (label: string) =>
  z
    .string()
    .min(1, `Enter ${label}`)
    .max(MAX_NAME_LENGTH, `${label} can have at most ${MAX_NAME_LENGTH} characters`)
    .regex(NAME_PATTERN, `Start ${label} with a letter and use letters, numbers, _ . and -`);

const tagsSchema = z
  .record(z.string().min(1).max(MAX_TAG_KEY_LENGTH), z.string().max(MAX_TAG_VALUE_LENGTH))
  .refine((tags) => Object.keys(tags).length <= MAX_TAGS, `Add at most ${MAX_TAGS} tags`);

const updateTagsSchema = z.object({
  tags: tagsSchema,
  /** The tags that the dialog was opened with. They are only compared. */
  loaded: z.record(z.string(), z.string()).optional(),
});

function criterionSchema<Key extends z.ZodType<string>>(key: Key) {
  return z
    .object({
      key,
      operator: z.enum(CRITERION_OPERATORS),
      values: z.array(z.string().min(1)),
    })
    .refine(
      ({ operator, values }) =>
        operator === 'exists'
          ? values.length <= 1 && ['true', 'false'].includes(values[0] ?? 'true')
          : values.length > 0,
      'Enter at least one value',
    );
}

const criteriaSchema = z
  .array(criterionSchema(z.enum(ARCHIVE_RULE_KEYS)))
  .min(1, 'Add at least one criterion')
  .max(MAX_CRITERIA)
  .refine(
    (criteria) => new Set(criteria.map((criterion) => criterion.key)).size === criteria.length,
    'Use each property once',
  );

/** A stored rule can have other properties, and a property with several operators. They stay. */
const editedCriteriaSchema = z
  .array(criterionSchema(z.string().min(1)))
  .min(1, 'Add at least one criterion')
  .refine(
    (criteria) =>
      new Set(criteria.map(({ key, operator }) => `${key} ${operator}`)).size === criteria.length,
    'Use each property and operator once',
  );

const createAnalyzerSchema = z.object({
  name: nameSchema('the analyzer name'),
  type: z.enum(EXTERNAL_ACCESS_TYPES),
  tags: tagsSchema.default({}),
});

const createArchiveRuleSchema = z.object({
  ruleName: nameSchema('the rule name'),
  criteria: criteriaSchema,
  archiveActiveFindings: z.boolean().default(false),
});

const updateArchiveRuleSchema = z.object({
  criteria: editedCriteriaSchema,
  archiveActiveFindings: z.boolean().default(false),
  /** The criteria that the page was opened with, which can have keys that the form lacks. */
  loaded: z
    .object({
      criteria: z.array(
        z.object({
          key: z.string(),
          operator: z.enum(CRITERION_OPERATORS),
          values: z.array(z.string()),
        }),
      ),
    })
    .optional(),
});

const findingsQuerySchema = z.object({ status: z.enum(FINDING_STATUSES).optional() });

export function createAccessAnalyzerRoutes(context: IamContext): Hono {
  const routes = new Hono();
  const base = '/access-analyzer/analyzers';

  routes.get(base, async (c) => c.json({ analyzers: await listAccountAnalyzers(context) }));
  routes.post(base, validate('json', createAnalyzerSchema), async (c) =>
    c.json({ analyzer: await createExternalAccessAnalyzer(context, c.req.valid('json')) }, 201),
  );
  routes.get('/access-analyzer/analyzers/:name', async (c) =>
    c.json({ analyzer: await getAnalyzer(context, c.req.param('name')) }),
  );
  routes.delete('/access-analyzer/analyzers/:name', async (c) => {
    await deleteAccountAnalyzer(context, c.req.param('name'));
    return c.body(null, 204);
  });
  routes.put(
    '/access-analyzer/analyzers/:name/tags',
    validate('json', updateTagsSchema),
    async (c) => {
      await setAnalyzerTags(context, c.req.param('name'), c.req.valid('json'));
      return c.body(null, 204);
    },
  );

  routes.get(
    '/access-analyzer/analyzers/:name/findings',
    validate('query', findingsQuerySchema),
    async (c) =>
      c.json({
        findings: await listFindings(context, c.req.param('name'), c.req.valid('query').status),
      }),
  );
  routes.get('/access-analyzer/analyzers/:name/findings/:id', async (c) =>
    c.json({ finding: await getFinding(context, c.req.param('name'), c.req.param('id')) }),
  );
  routes.post('/access-analyzer/analyzers/:name/findings/:id/rescan', async (c) => {
    await rescanFinding(context, c.req.param('name'), c.req.param('id'));
    return c.body(null, 204);
  });

  routes.get('/access-analyzer/analyzers/:name/archive-rules', async (c) =>
    c.json({ archiveRules: await listArchiveRules(context, c.req.param('name')) }),
  );
  routes.post(
    '/access-analyzer/analyzers/:name/archive-rules',
    validate('json', createArchiveRuleSchema),
    async (c) =>
      c.json(
        {
          archiveRule: await createArchiveRule(context, c.req.param('name'), c.req.valid('json')),
        },
        201,
      ),
  );
  routes.get('/access-analyzer/analyzers/:name/archive-rules/:rule', async (c) =>
    c.json({
      archiveRule: await getArchiveRule(context, c.req.param('name'), c.req.param('rule')),
    }),
  );
  routes.put(
    '/access-analyzer/analyzers/:name/archive-rules/:rule',
    validate('json', updateArchiveRuleSchema),
    async (c) => {
      const { loaded, ...input } = c.req.valid('json');
      await updateArchiveRule(context, c.req.param('name'), c.req.param('rule'), input, loaded);
      return c.body(null, 204);
    },
  );
  routes.delete('/access-analyzer/analyzers/:name/archive-rules/:rule', async (c) => {
    await deleteArchiveRule(context, c.req.param('name'), c.req.param('rule'));
    return c.body(null, 204);
  });
  routes.post('/access-analyzer/analyzers/:name/archive-rules/:rule/apply', async (c) => {
    await applyArchiveRule(context, c.req.param('name'), c.req.param('rule'));
    return c.body(null, 204);
  });
  return routes;
}
