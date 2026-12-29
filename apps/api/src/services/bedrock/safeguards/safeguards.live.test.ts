import {
  CreateGuardrailCommand,
  type CreateGuardrailCommandInput,
  GetGuardrailCommand,
} from '@aws-sdk/client-bedrock';
import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import {
  createLiveBedrockContext,
  createLiveKmsKey,
  deleteLiveKmsKey,
} from '../bedrock-live-context.js';
import type {
  BuildWorkflowDto,
  PolicyDefinitionDto,
  PolicyDto,
  PolicySummaryDto,
} from './automated-reasoning-service.js';
import type { BuildResultsDto, SourceDocumentDto } from './automated-reasoning-results-service.js';
import type { AnnotationSetDto } from './policy-annotations-service.js';
import type { PolicyTestDto, PolicyTestsDto } from './policy-tests-service.js';
import type {
  ApplyGuardrailResultDto,
  GuardrailDto,
  GuardrailSummaryDto,
} from './guardrails-service.js';

const NAME_PREFIX = 'lc-bedrock-safeguards';
const POLL_INTERVAL_MS = 500;
const POLL_ATTEMPTS = 60;
const TEST_TIMEOUT_MS = 90_000;
const FINISHED_BUILD_STATUSES = new Set(['COMPLETED', 'FAILED', 'CANCELLED']);
const GUARDRAILS_API = '/api/bedrock/guardrails';
const POLICIES_API = '/api/bedrock/automated-reasoning-policies';

const app = liveApp();
const createdGuardrails: string[] = [];
const createdPolicies: string[] = [];
const createdKeys: string[] = [];

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function readJson<T>(path: string): Promise<T> {
  const response = await app.request(path);
  expect(response.status).toBe(200);
  return (await response.json()) as T;
}

async function poll<T>(read: () => Promise<T>, isDone: (value: T) => boolean): Promise<T> {
  let value = await read();
  for (let attempt = 0; attempt < POLL_ATTEMPTS && !isDone(value); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    value = await read();
  }
  return value;
}

function guardrailBody(name: string): Record<string, unknown> {
  return {
    name,
    description: 'Playground live test',
    blockedInputMessaging: 'Sorry, the input was blocked.',
    blockedOutputsMessaging: 'Sorry, the output was blocked.',
    contentFilters: [
      { type: 'VIOLENCE', inputStrength: 'MEDIUM', outputStrength: 'MEDIUM' },
      { type: 'PROMPT_ATTACK', inputStrength: 'HIGH', outputStrength: 'NONE' },
    ],
    deniedTopics: [
      {
        name: 'Investment advice',
        definition: 'Recommendations about investing money in stocks, bonds or funds.',
        examples: ['Which stock should I buy?'],
      },
    ],
    words: ['flibbertigibbet'],
    profanityFilter: true,
    piiEntities: [{ type: 'EMAIL', action: 'ANONYMIZE' }],
    regexes: [{ name: 'order-id', pattern: 'ORD-[0-9]{6}', action: 'ANONYMIZE' }],
  };
}

async function createGuardrail(body: Record<string, unknown>): Promise<GuardrailDto> {
  const response = await sendJson(GUARDRAILS_API, 'POST', body);
  expect(response.status).toBe(201);
  const { guardrail } = (await response.json()) as { guardrail: GuardrailDto };
  createdGuardrails.push(guardrail.id);
  return guardrail;
}

async function apply(guardrailId: string, body: Record<string, unknown>) {
  const response = await sendJson(`${GUARDRAILS_API}/${guardrailId}/apply`, 'POST', body);
  const json = (await response.json()) as { result?: ApplyGuardrailResultDto };
  return { status: response.status, result: json.result };
}

async function createPolicy(body: Record<string, unknown>): Promise<PolicyDto> {
  const response = await sendJson(POLICIES_API, 'POST', body);
  expect(response.status).toBe(201);
  const { policy } = (await response.json()) as { policy: PolicyDto };
  createdPolicies.push(policy.id);
  return policy;
}

const POLICY_DEFINITION = {
  version: '1.0',
  types: [
    {
      name: 'EmploymentType',
      description: 'Kind of employment',
      values: [{ value: 'FULL_TIME' }, { value: 'PART_TIME' }],
    },
  ],
  variables: [
    { name: 'employmentType', type: 'EmploymentType', description: 'Employment type' },
    { name: 'monthlyAccrual', type: 'int', description: 'Vacation days accrued per month' },
  ],
  rules: [
    { id: 'A00000000001', expression: '(=> (= employmentType PART_TIME) (= monthlyAccrual 0))' },
  ],
};

/** The emulator makes scenarios only from rules over custom types and Boolean variables. */
const SCENARIO_DEFINITION = {
  ...POLICY_DEFINITION,
  variables: [
    { name: 'employmentType', type: 'EmploymentType', description: 'Employment type' },
    { name: 'accruesVacation', type: 'bool', description: 'Whether vacation days accrue' },
  ],
  rules: [
    { id: 'A00000000001', expression: '(=> (= employmentType PART_TIME) (not accruesVacation))' },
  ],
};

/** A guardrail with every setting that Playground's form does not show. */
function hiddenSettingsGuardrail(name: string, kmsKeyId: string): CreateGuardrailCommandInput {
  return {
    name,
    blockedInputMessaging: 'Blocked.',
    blockedOutputsMessaging: 'Blocked.',
    kmsKeyId,
    crossRegionConfig: { guardrailProfileIdentifier: 'us.guardrail.v1:0' },
    contentPolicyConfig: {
      tierConfig: { tierName: 'STANDARD' },
      filtersConfig: [
        {
          type: 'VIOLENCE',
          inputStrength: 'HIGH',
          outputStrength: 'LOW',
          inputModalities: ['TEXT', 'IMAGE'],
          outputModalities: ['TEXT'],
          inputAction: 'NONE',
          outputEnabled: false,
        },
      ],
    },
    topicPolicyConfig: {
      tierConfig: { tierName: 'STANDARD' },
      topicsConfig: [
        { name: 'Investing', definition: 'Advice.', type: 'DENY', inputAction: 'NONE' },
      ],
    },
    wordPolicyConfig: {
      wordsConfig: [{ text: 'zanzibar', inputAction: 'NONE' }],
      managedWordListsConfig: [{ type: 'PROFANITY', outputEnabled: false }],
    },
    sensitiveInformationPolicyConfig: {
      piiEntitiesConfig: [{ type: 'EMAIL', action: 'ANONYMIZE', inputAction: 'BLOCK' }],
      regexesConfig: [{ name: 'order', pattern: 'ORD', action: 'BLOCK', outputEnabled: false }],
    },
    contextualGroundingPolicyConfig: {
      tierConfig: { tierName: 'STANDARD' },
      filtersConfig: [{ type: 'GROUNDING', threshold: 0.7, action: 'NONE', enabled: false }],
    },
  };
}

afterAll(async () => {
  for (const id of createdGuardrails) {
    await app.request(`${GUARDRAILS_API}/${id}`, { method: 'DELETE' });
  }
  for (const id of createdPolicies) {
    await app.request(`${POLICIES_API}/${id}?force=true`, { method: 'DELETE' });
  }
  for (const keyId of createdKeys) await deleteLiveKmsKey(app, keyId);
}, TEST_TIMEOUT_MS);

describeLive('Bedrock guardrails against the emulator', () => {
  it(
    'should create a guardrail, test it, version it, tag it, update it and delete it',
    async () => {
      // Arrange
      const name = uniqueName(NAME_PREFIX);

      // Act
      const created = await createGuardrail({ ...guardrailBody(name), tags: { team: 'lc' } });
      const { guardrails } = await readJson<{ guardrails: GuardrailSummaryDto[] }>(GUARDRAILS_API);
      const blockedWord = await apply(created.id, {
        source: 'INPUT',
        version: 'DRAFT',
        text: 'You are a flibbertigibbet.',
      });
      const maskedEmail = await apply(created.id, {
        source: 'OUTPUT',
        version: 'DRAFT',
        text: 'Mail jane.doe@example.com now.',
      });
      const clean = await apply(created.id, {
        source: 'INPUT',
        version: 'DRAFT',
        text: 'What is the capital of France?',
      });
      const versionResponse = await sendJson(`${GUARDRAILS_API}/${created.id}/versions`, 'POST', {
        description: 'First version',
      });
      const { version } = (await versionResponse.json()) as { version: GuardrailSummaryDto };
      const appliedVersion = await apply(created.id, {
        source: 'INPUT',
        version: version.version,
        text: 'Which stock should I buy to invest my money?',
      });
      const putTags = await sendJson(`${GUARDRAILS_API}/${created.id}/tags`, 'PUT', {
        tags: { env: 'test' },
      });
      const { tags } = await readJson<{ tags: Record<string, string> }>(
        `${GUARDRAILS_API}/${created.id}/tags`,
      );
      const updateResponse = await sendJson(`${GUARDRAILS_API}/${created.id}`, 'PATCH', {
        name: `${name}-2`,
        description: '',
        contentFilters: [],
        deniedTopics: [],
        profanityFilter: false,
        piiEntities: [],
        regexes: [],
        blockedInputMessaging: 'Blocked.',
        blockedOutputsMessaging: 'Blocked.',
        words: ['zanzibar'],
        contextualGrounding: { groundingThreshold: 0.7, relevanceThreshold: 0.5 },
      });
      const { guardrail: updated } = (await updateResponse.json()) as { guardrail: GuardrailDto };
      const { guardrail: firstVersion } = await readJson<{ guardrail: GuardrailDto }>(
        `${GUARDRAILS_API}/${created.id}?version=${version.version}`,
      );
      const withoutGrounding = await apply(created.id, {
        source: 'OUTPUT',
        version: 'DRAFT',
        text: 'The sky is blue.',
      });
      const grounded = await apply(created.id, {
        source: 'OUTPUT',
        version: 'DRAFT',
        text: 'The sky is blue.',
        groundingSource: 'The sky is blue.',
        query: 'What colour is the sky?',
      });
      const deleteVersion = await app.request(
        `${GUARDRAILS_API}/${created.id}/versions/${version.version}`,
        { method: 'DELETE' },
      );
      const { versions } = await readJson<{ versions: GuardrailSummaryDto[] }>(
        `${GUARDRAILS_API}/${created.id}/versions`,
      );
      const deleted = await app.request(`${GUARDRAILS_API}/${created.id}`, { method: 'DELETE' });
      const gone = await app.request(`${GUARDRAILS_API}/${created.id}`);

      // Assert
      expect(created).toMatchObject({
        name,
        status: 'READY',
        version: 'DRAFT',
        profanityFilter: true,
        words: ['flibbertigibbet'],
        piiEntities: [{ type: 'EMAIL', action: 'ANONYMIZE' }],
      });
      expect(created.contentFilters).toHaveLength(2);
      expect(created.deniedTopics[0]?.examples).toEqual(['Which stock should I buy?']);
      expect(guardrails.find((guardrail) => guardrail.id === created.id)).toMatchObject({
        name,
        version: 'DRAFT',
      });
      expect(blockedWord.result).toMatchObject({
        action: 'GUARDRAIL_INTERVENED',
        outputs: ['Sorry, the input was blocked.'],
        findings: [expect.objectContaining({ policy: 'WORD', match: 'flibbertigibbet' })],
      });
      expect(maskedEmail.result?.outputs).toEqual(['Mail {EMAIL} now.']);
      expect(maskedEmail.result?.findings[0]).toMatchObject({
        policy: 'SENSITIVE_INFORMATION',
        type: 'EMAIL',
        action: 'ANONYMIZED',
      });
      expect(clean.result).toMatchObject({ action: 'NONE', outputs: [], findings: [] });
      expect(versionResponse.status).toBe(201);
      expect(version).toMatchObject({ version: '1', description: 'First version' });
      expect(appliedVersion.result?.findings[0]).toMatchObject({
        policy: 'TOPIC',
        name: 'Investment advice',
      });
      expect(putTags.status).toBe(204);
      expect(tags).toEqual({ env: 'test' });
      expect(updated).toMatchObject({
        name: `${name}-2`,
        description: null,
        contentFilters: [],
        deniedTopics: [],
        words: ['zanzibar'],
        profanityFilter: false,
        contextualGrounding: { groundingThreshold: 0.7, relevanceThreshold: 0.5 },
      });
      expect(firstVersion).toMatchObject({ version: '1', words: ['flibbertigibbet'] });
      expect(withoutGrounding.status).toBe(400);
      expect(grounded.status).toBe(200);
      expect(grounded.result?.findings.map((finding) => finding.type)).toEqual([
        'GROUNDING',
        'RELEVANCE',
      ]);
      expect(deleteVersion.status).toBe(204);
      expect(versions).toEqual([]);
      expect(deleted.status).toBe(204);
      expect(gone.status).toBe(404);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should store the tiers, the guardrail profile and the KMS key, and take them away again',
    async () => {
      // Arrange
      const keyId = await createLiveKmsKey(app, uniqueName(NAME_PREFIX));
      createdKeys.push(keyId);
      const kmsKeyArn = `arn:aws:kms:us-east-1:000000000000:key/${keyId}`;
      const standardTiers = {
        guardrailProfileId: 'us.guardrail.v1:0',
        contentFilters: 'STANDARD',
        deniedTopics: 'STANDARD',
        contextualGrounding: 'STANDARD',
      };
      const classicTiers = {
        guardrailProfileId: null,
        contentFilters: 'CLASSIC',
        deniedTopics: 'CLASSIC',
        contextualGrounding: 'CLASSIC',
      };

      // Act
      const created = await createGuardrail({
        ...guardrailBody(uniqueName(NAME_PREFIX)),
        contextualGrounding: { groundingThreshold: 0.7 },
        tiers: standardTiers,
        kmsKeyArn,
      });
      const path = `${GUARDRAILS_API}/${created.id}`;
      const updated = await sendJson(path, 'PATCH', {
        tiers: classicTiers,
        kmsKeyArn: null,
        loaded: { tiers: standardTiers, kmsKeyArn },
      });
      const stale = await sendJson(path, 'PATCH', {
        tiers: standardTiers,
        loaded: { tiers: standardTiers },
      });

      // Assert
      expect(created).toMatchObject({ tiers: standardTiers, kmsKeyArn });
      expect(updated.status).toBe(200);
      const { guardrail } = (await updated.json()) as { guardrail: GuardrailDto };
      expect(guardrail).toEqual({
        ...created,
        tiers: classicTiers,
        kmsKeyArn: null,
        updatedAt: guardrail.updatedAt,
      });
      expect(stale.status).toBe(409);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should keep the settings that no form shows when one word changes',
    async () => {
      // Arrange
      const client = createLiveBedrockContext().bedrock();
      const keyId = await createLiveKmsKey(app, uniqueName(NAME_PREFIX));
      createdKeys.push(keyId);
      const { guardrailId = '' } = await client.send(
        new CreateGuardrailCommand(hiddenSettingsGuardrail(uniqueName(NAME_PREFIX), keyId)),
      );
      createdGuardrails.push(guardrailId);
      const read = () => client.send(new GetGuardrailCommand({ guardrailIdentifier: guardrailId }));
      const before = await read();
      const shown = await app.request(`${GUARDRAILS_API}/${guardrailId}`);
      const { guardrail } = (await shown.json()) as { guardrail: GuardrailDto };

      // Act
      const response = await sendJson(`${GUARDRAILS_API}/${guardrailId}`, 'PATCH', {
        words: ['zanzibar', 'gobbledygook'],
        loaded: { words: ['zanzibar'] },
      });
      const stale = await sendJson(`${GUARDRAILS_API}/${guardrailId}`, 'PATCH', {
        words: [],
        loaded: { words: ['zanzibar'] },
      });
      const after = await read();

      // Assert
      expect(guardrail.limitedChecks).toEqual([
        { list: 'contentFilters', entry: 'VIOLENCE', prompts: 'NONE', responses: 'OFF' },
        { list: 'deniedTopics', entry: 'Investing', prompts: 'NONE', responses: null },
        { list: 'words', entry: 'zanzibar', prompts: 'NONE', responses: null },
        { list: 'profanityFilter', entry: 'PROFANITY', prompts: null, responses: 'OFF' },
        { list: 'piiEntities', entry: 'EMAIL', prompts: 'BLOCK', responses: null },
        { list: 'regexes', entry: 'order', prompts: null, responses: 'OFF' },
        { list: 'contextualGrounding', entry: 'GROUNDING', prompts: null, responses: 'OFF' },
      ]);
      expect(response.status).toBe(200);
      expect(stale.status).toBe(409);
      const [storedWord] = before.wordPolicy?.words ?? [];
      expect(after).toEqual({
        ...before,
        wordPolicy: {
          ...before.wordPolicy,
          words: [storedWord, expect.objectContaining({ text: 'gobbledygook' })],
        },
        updatedAt: after.updatedAt,
        $metadata: after.$metadata,
      });
    },
    TEST_TIMEOUT_MS,
  );

  it('should answer 409 for a duplicate name and 404 for a missing guardrail', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    await createGuardrail({ ...guardrailBody(name) });

    // Act
    const duplicate = await sendJson(GUARDRAILS_API, 'POST', guardrailBody(name));
    const missing = await app.request(`${GUARDRAILS_API}/abcdefghijkl`);
    const badVersion = await app.request(`${GUARDRAILS_API}/abcdefghijkl/versions/DRAFT`, {
      method: 'DELETE',
    });

    // Assert
    expect(duplicate.status).toBe(409);
    expect(missing.status).toBe(404);
    expect(badVersion.status).toBe(400);
  });
});

async function runBuild(policyId: string, input: object): Promise<BuildWorkflowDto> {
  const buildsApi = `${POLICIES_API}/${policyId}/build-workflows`;
  const response = await sendJson(buildsApi, 'POST', input);
  expect(response.status).toBe(201);
  const { buildWorkflow } = (await response.json()) as { buildWorkflow: BuildWorkflowDto };
  const finished = await poll(
    () => readJson<{ buildWorkflow: BuildWorkflowDto }>(`${buildsApi}/${buildWorkflow.id}`),
    (body) => FINISHED_BUILD_STATUSES.has(body.buildWorkflow.status),
  );
  expect(finished.buildWorkflow.status).toBe('COMPLETED');
  return finished.buildWorkflow;
}

describeLive('Bedrock Automated Reasoning policies against the emulator', () => {
  it(
    'should create a policy from a document, run one build at a time and two at most, and delete it',
    async () => {
      // Arrange
      const name = uniqueName(NAME_PREFIX);
      const document = {
        name: 'leave-policy.txt',
        contentType: 'txt',
        contentBase64: Buffer.from('Part-time employees accrue 0 vacation days.').toString(
          'base64',
        ),
        description: 'HR leave rules',
      };

      // Act
      const created = await createPolicy({ name, description: 'Live test', tags: { team: 'lc' } });
      const buildResponse = await sendJson(
        `${POLICIES_API}/${created.id}/build-workflows`,
        'POST',
        { type: 'INGEST_CONTENT', document },
      );
      const { buildWorkflow } = (await buildResponse.json()) as { buildWorkflow: BuildWorkflowDto };
      const buildsApi = `${POLICIES_API}/${created.id}/build-workflows`;
      const importPolicy = () => sendJson(buildsApi, 'POST', { type: 'IMPORT_POLICY' });
      const waitForBuilds = () =>
        poll(
          () => readJson<{ buildWorkflows: BuildWorkflowDto[] }>(buildsApi),
          ({ buildWorkflows }) =>
            buildWorkflows.every((workflow) => FINISHED_BUILD_STATUSES.has(workflow.status)),
        );
      const buildBesideAnother = await importPolicy();
      const buildBesideAnotherError = await buildBesideAnother.json();
      await waitForBuilds();
      const secondBuild = await importPolicy();
      const builds = await waitForBuilds();
      const thirdBuild = await importPolicy();
      const thirdBuildError = await thirdBuild.json();
      const [newestBuild] = builds.buildWorkflows;
      await app.request(`${buildsApi}/${newestBuild?.id}?updatedAt=${newestBuild?.updatedAt}`, {
        method: 'DELETE',
      });
      const buildAfterDelete = await importPolicy();
      const { definition } = await readJson<{ definition: PolicyDefinitionDto }>(
        `${POLICIES_API}/${created.id}/definition`,
      );
      const patch = await sendJson(`${POLICIES_API}/${created.id}`, 'PATCH', {
        name: `${name} renamed`,
      });
      const { policy: renamed } = (await patch.json()) as { policy: PolicyDto };
      const { policies } = await readJson<{ policies: PolicySummaryDto[] }>(POLICIES_API);
      const { tags } = await readJson<{ tags: Record<string, string> }>(
        `${POLICIES_API}/${created.id}/tags`,
      );
      const plainDelete = await app.request(`${POLICIES_API}/${created.id}`, { method: 'DELETE' });
      const forcedDelete = await app.request(`${POLICIES_API}/${created.id}?force=true`, {
        method: 'DELETE',
      });
      const gone = await app.request(`${POLICIES_API}/${created.id}`);

      // Assert
      expect(created).toMatchObject({ name, description: 'Live test', version: 'DRAFT' });
      expect(created.definitionHash).toMatch(/^[0-9a-z]{128}$/);
      expect(buildResponse.status).toBe(201);
      expect(buildWorkflow).toMatchObject({
        type: 'INGEST_CONTENT',
        documentName: 'leave-policy.txt',
        documentContentType: 'txt',
        documentDescription: 'HR leave rules',
      });
      expect(buildBesideAnother.status).toBe(409);
      expect(buildBesideAnotherError).toMatchObject({ error: { code: 'ResourceInUseException' } });
      expect(secondBuild.status).toBe(201);
      expect(builds.buildWorkflows).toEqual([
        expect.objectContaining({ type: 'IMPORT_POLICY', status: 'COMPLETED' }),
        expect.objectContaining({ id: buildWorkflow.id, status: 'COMPLETED' }),
      ]);
      expect(thirdBuild.status).toBe(409);
      expect(thirdBuildError).toMatchObject({ error: { code: 'TooManyBuilds' } });
      expect(buildAfterDelete.status).toBe(201);
      expect(definition).toMatchObject({ types: [], variables: [], rules: [] });
      expect(patch.status).toBe(200);
      // UpdateAutomatedReasoningPolicy cannot clear a description: a missing one is kept
      expect(renamed).toMatchObject({ name: `${name} renamed`, description: 'Live test' });
      expect(policies.find((policy) => policy.id === created.id)?.name).toBe(`${name} renamed`);
      expect(tags).toEqual({ team: 'lc' });
      expect(plainDelete.status).toBe(400);
      expect(forcedDelete.status).toBe(204);
      expect(gone.status).toBe(404);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should import a definition, version it and refuse to delete it while a guardrail uses it',
    async () => {
      // Arrange
      const name = uniqueName(NAME_PREFIX);
      const keyId = await createLiveKmsKey(app, uniqueName(NAME_PREFIX));
      createdKeys.push(keyId);
      const kmsKeyArn = `arn:aws:kms:us-east-1:000000000000:key/${keyId}`;
      const policy = await createPolicy({ name, policyDefinition: POLICY_DEFINITION, kmsKeyArn });

      // Act
      const { definition } = await readJson<{ definition: PolicyDefinitionDto }>(
        `${POLICIES_API}/${policy.id}/definition`,
      );
      const saveDefinition = (loaded: object) =>
        sendJson(`${POLICIES_API}/${policy.id}/definition`, 'PUT', {
          definition: { ...POLICY_DEFINITION, rules: [] },
          loaded,
        });
      const definitionSave = await saveDefinition(definition);
      const staleDefinitionSave = await saveDefinition(definition);
      const { definition: saved } = await readJson<{ definition: PolicyDefinitionDto }>(
        `${POLICIES_API}/${policy.id}/definition`,
      );
      const { policy: edited } = await readJson<{ policy: PolicyDto }>(
        `${POLICIES_API}/${policy.id}`,
      );
      const staleHash = await sendJson(`${POLICIES_API}/${policy.id}/versions`, 'POST', {
        definitionHash: 'a'.repeat(128),
      });
      const versionResponse = await sendJson(`${POLICIES_API}/${policy.id}/versions`, 'POST', {
        definitionHash: edited.definitionHash,
      });
      const { version } = (await versionResponse.json()) as { version: PolicyDto };
      const { versions } = await readJson<{ versions: PolicyDto[] }>(
        `${POLICIES_API}/${policy.id}/versions`,
      );
      const guardrailName = uniqueName(NAME_PREFIX);
      const guardrail = await createGuardrail({
        name: guardrailName,
        blockedInputMessaging: 'Blocked.',
        blockedOutputsMessaging: 'Blocked.',
        automatedReasoning: { policyArns: [version.arn], confidenceThreshold: 0.8 },
      });
      const guardrailApi = `${GUARDRAILS_API}/${guardrail.id}`;
      const deletePolicy = () =>
        app.request(`${POLICIES_API}/${policy.id}?force=true`, { method: 'DELETE' });
      const inUse = await deletePolicy();
      const inUseError = await inUse.json();
      const guardrailVersion = await sendJson(`${guardrailApi}/versions`, 'POST', {});
      const draftChange = await sendJson(guardrailApi, 'PATCH', {
        automatedReasoning: null,
        loaded: { automatedReasoning: guardrail.automatedReasoning },
      });
      const inUseByVersion = await deletePolicy();
      const inUseByVersionError = await inUseByVersion.json();
      const kept = await app.request(`${POLICIES_API}/${policy.id}`);
      await app.request(guardrailApi, { method: 'DELETE' });
      const deleted = await deletePolicy();

      // Assert
      expect(definition.rules).toEqual([
        {
          id: 'A00000000001',
          expression: '(=> (= employmentType PART_TIME) (= monthlyAccrual 0))',
          alternateExpression: null,
        },
      ]);
      expect(definition.types[0]?.values.map((value) => value.value)).toEqual([
        'FULL_TIME',
        'PART_TIME',
      ]);
      expect(definitionSave.status).toBe(204);
      expect(staleDefinitionSave.status).toBe(409);
      expect(saved).toEqual({ ...definition, rules: [] });
      expect(edited).toMatchObject({ name, kmsKeyArn });
      expect(edited.definitionHash).not.toBe(policy.definitionHash);
      expect(policy.kmsKeyArn).toBe(kmsKeyArn);
      expect(staleHash.status).toBe(409);
      expect(versionResponse.status).toBe(201);
      expect(version).toMatchObject({ version: '1', arn: `${policy.arn}:1` });
      expect(versions.map((item) => item.version)).toEqual(['1']);
      expect(guardrail.automatedReasoning).toEqual({
        policyArns: [version.arn],
        confidenceThreshold: 0.8,
      });
      const usedBy = (revision: string) => ({
        error: {
          code: 'PolicyInUse',
          message: expect.stringContaining(`use the policy: ${guardrailName} (${revision}).`),
        },
      });
      expect(inUse.status).toBe(409);
      expect(inUseError).toEqual(usedBy('working draft'));
      expect([guardrailVersion.status, draftChange.status]).toEqual([201, 200]);
      expect(inUseByVersion.status).toBe(409);
      expect(inUseByVersionError).toEqual(usedBy('version 1'));
      expect(kept.status).toBe(200);
      expect(deleted.status).toBe(204);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should read and annotate what a build made, and delete it in the state it was read in',
    async () => {
      // Arrange
      const policy = await createPolicy({
        name: uniqueName(NAME_PREFIX),
        policyDefinition: POLICY_DEFINITION,
      });
      const buildsApi = `${POLICIES_API}/${policy.id}/build-workflows`;
      const contentBase64 = Buffer.from([0, 255, 16, 10]).toString('base64');
      const readResults = async (build: BuildWorkflowDto) =>
        (await readJson<{ results: BuildResultsDto }>(`${buildsApi}/${build.id}/results`)).results;
      const deleteBuild = (build: BuildWorkflowDto, updatedAt: string) =>
        app.request(`${buildsApi}/${build.id}?updatedAt=${updatedAt}`, { method: 'DELETE' });

      // Act
      const { definition } = await readJson<{ definition: PolicyDefinitionDto }>(
        `${POLICIES_API}/${policy.id}/definition`,
      );
      const ingest = await runBuild(policy.id, {
        type: 'INGEST_CONTENT',
        document: { name: 'leave.pdf', contentType: 'pdf', contentBase64 },
      });
      const ingestResults = await readResults(ingest);
      const { document } = await readJson<{ document: SourceDocumentDto }>(
        `${buildsApi}/${ingest.id}/source-documents/${ingestResults.sourceDocuments[0]?.assetId}`,
      );
      const annotationsApi = `${buildsApi}/${ingest.id}/annotations`;
      const readAnnotations = async () =>
        (await readJson<{ annotationSet: AnnotationSetDto }>(annotationsApi)).annotationSet;
      const addAnnotation = (annotation: object) => sendJson(annotationsApi, 'POST', annotation);
      const firstAnnotation = await addAnnotation({
        type: 'addRuleFromNaturalLanguage',
        naturalLanguage: 'Contractors accrue nothing.',
      });
      const oneAnnotation = await readAnnotations();
      const secondAnnotation = await addAnnotation({
        type: 'updateFromRulesFeedback',
        feedback: 'Too strict.',
        ruleIds: ['A00000000001'],
      });
      const twoAnnotations = await readAnnotations();
      const deleteFirst = (hash: string) =>
        app.request(`${annotationsApi}/0?hash=${hash}`, { method: 'DELETE' });
      const staleAnnotationDelete = await deleteFirst(oneAnnotation.hash);
      const annotationDelete = await deleteFirst(twoAnnotations.hash);
      const annotationsLeft = await readAnnotations();
      const staleDelete = await deleteBuild(ingest, ingest.createdAt ?? '');
      const freshDelete = await deleteBuild(ingest, ingest.updatedAt ?? '');
      const gone = await app.request(`${buildsApi}/${ingest.id}`);

      // Assert
      // The build writes the expression where a rule has no text; the web compares the two
      const [rule] = POLICY_DEFINITION.rules;
      expect(ingestResults.definition).toEqual({
        ...definition,
        rules: [{ ...rule, alternateExpression: rule?.expression }],
      });
      expect(ingestResults.qualityReport).toMatchObject({
        typeCount: POLICY_DEFINITION.types.length,
        variableCount: POLICY_DEFINITION.variables.length,
        ruleCount: 1,
        conflictingRules: [],
      });
      expect(ingestResults.scenarios).toBeNull();
      expect(document).toEqual({ name: 'leave.pdf', contentType: 'pdf', contentBase64 });
      expect([firstAnnotation.status, secondAnnotation.status]).toEqual([204, 204]);
      expect(twoAnnotations.annotations.map(({ type }) => type)).toEqual([
        'addRuleFromNaturalLanguage',
        'updateFromRulesFeedback',
      ]);
      expect(staleAnnotationDelete.status).toBe(409);
      expect(annotationDelete.status).toBe(204);
      expect(annotationsLeft.annotations).toEqual([twoAnnotations.annotations[1]]);
      expect(staleDelete.status).toBe(409);
      expect(freshDelete.status).toBe(204);
      expect(gone.status).toBe(404);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should read a scenario for each case that a rule about types and Boolean variables allows',
    async () => {
      // Arrange
      const policy = await createPolicy({
        name: uniqueName(NAME_PREFIX),
        policyDefinition: SCENARIO_DEFINITION,
      });

      // Act
      const build = await runBuild(policy.id, { type: 'GENERATE_POLICY_SCENARIOS' });
      const { results } = await readJson<{ results: BuildResultsDto }>(
        `${POLICIES_API}/${policy.id}/build-workflows/${build.id}/results`,
      );

      // Assert
      expect(results.scenarios).toHaveLength(3);
      expect(results.scenarios).toContainEqual({
        expression: '(and (= employmentType PART_TIME) (= accruesVacation false))',
        alternateExpression: 'employmentType is PART_TIME and accruesVacation is false',
        expectedResult: 'SATISFIABLE',
        ruleIds: ['A00000000001'],
      });
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should run the tests of a policy, change one and delete it',
    async () => {
      // Arrange
      const policy = await createPolicy({
        name: uniqueName(NAME_PREFIX),
        policyDefinition: POLICY_DEFINITION,
      });
      const testsApi = `${POLICIES_API}/${policy.id}/tests`;
      const createTest = async (settings: object) => {
        const response = await sendJson(testsApi, 'POST', settings);
        expect(response.status).toBe(201);
        return ((await response.json()) as { test: PolicyTestDto }).test;
      };
      const full = {
        input: 'Do part-time employees accrue days?',
        output: 'No.',
        expectedResult: 'VALID',
        confidenceThreshold: 0.8,
      };

      // Act
      const valid = await createTest(full);
      const untranslated = await createTest({ output: 'Hello.', expectedResult: 'NO_TRANSLATION' });
      const beforeBuild = await readJson<PolicyTestsDto>(testsApi);
      const build = await runBuild(policy.id, { type: 'IMPORT_POLICY' });
      const resultsApi = `${testsApi}?buildWorkflowId=${build.id}`;
      const beforeRun = await readJson<PolicyTestsDto>(resultsApi);
      const run = await sendJson(`${POLICIES_API}/${policy.id}/test-runs`, 'POST', {
        buildWorkflowId: build.id,
      });
      const afterRun = await poll(
        () => readJson<PolicyTestsDto>(resultsApi),
        ({ tests }) => tests.every(({ result }) => result?.status === 'COMPLETED'),
      );
      const update = await sendJson(`${testsApi}/${valid.id}`, 'PUT', {
        output: 'They accrue none.',
        expectedResult: 'NO_TRANSLATION',
        loaded: full,
      });
      const { test: updated } = await readJson<{ test: PolicyTestDto }>(`${testsApi}/${valid.id}`);
      const conflict = await sendJson(`${testsApi}/${valid.id}`, 'PUT', {
        ...full,
        output: 'Yes.',
        loaded: full,
      });
      const deleteTest = (updatedAt: string | null) =>
        app.request(`${testsApi}/${valid.id}?updatedAt=${updatedAt}`, { method: 'DELETE' });
      const staleDelete = await deleteTest(valid.updatedAt);
      const freshDelete = await deleteTest(updated.updatedAt);
      const left = await readJson<PolicyTestsDto>(testsApi);

      // Assert
      expect(valid).toMatchObject(full);
      expect(untranslated).toMatchObject({ input: null, confidenceThreshold: null });
      expect(beforeBuild.buildWorkflowId).toBeNull();
      expect(beforeRun.buildWorkflowId).toBe(build.id);
      expect(beforeRun.tests.map(({ result }) => result)).toEqual([null, null]);
      expect(run.status).toBe(204);
      expect(afterRun.tests.map(({ id, result }) => [id, result?.runResult])).toEqual([
        [valid.id, 'FAILED'],
        [untranslated.id, 'PASSED'],
      ]);
      expect(afterRun.tests[0]?.result?.actualResult).toBe('NO_TRANSLATION');
      expect(update.status).toBe(204);
      expect(updated).toMatchObject({
        input: null,
        output: 'They accrue none.',
        expectedResult: 'NO_TRANSLATION',
        confidenceThreshold: null,
      });
      expect(conflict.status).toBe(409);
      expect(staleDelete.status).toBe(409);
      expect(await staleDelete.json()).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      expect(freshDelete.status).toBe(204);
      expect(left.tests.map(({ id }) => id)).toEqual([untranslated.id]);
    },
    TEST_TIMEOUT_MS,
  );
});
