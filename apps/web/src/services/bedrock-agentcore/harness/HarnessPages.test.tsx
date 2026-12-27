import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { NETWORK_ROUTES, SECURITY_GROUP_ID, SUBNET_ID } from '../runtime/runtime-test-data';
import { API as TOOLS_API, SERVICE_ROLES } from '../tools/tools-test-data';
import {
  API,
  createHarness,
  FORM_ROUTES,
  FUNCTION_ARN,
  HARNESS_ID,
  HARNESS_NAME,
  harnessSummary,
  HOOKS,
  MEMORY_ARN,
  MODEL_ID,
  SKILLS,
} from './harness-test-data';
import type { HarnessSkill } from './harness-types';

const DETAILS = `/bedrock-agentcore/harnesses/${HARNESS_ID}`;
const PLAYGROUND = '/bedrock-agentcore/harnesses/playground';
const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:lc-topic';
/** What the lists of functions and of the VPC read. */
const PICKER_ROUTES = {
  ...NETWORK_ROUTES,
  '/api/lambda/functions': {
    body: { functions: [{ functionName: 'lc-guard', functionArn: FUNCTION_ARN, runtime: null }] },
  },
};
const HARNESS_ROUTE = { [API.harness]: { body: { harness: createHarness() } } };

describe('harness pages', () => {
  describe('list', () => {
    it('should list the harnesses beside the agents and delete one with its memory', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const deletePath = `${API.harness}?withManagedMemory=true`;
      const fetchMock = mockApi({
        '/api/bedrock-agentcore/agent-runtimes': { body: { agentRuntimes: [] } },
        [API.harnesses]: () => ({ body: { harnesses: isDeleted ? [] : [harnessSummary()] } }),
        ...HARNESS_ROUTE,
        [`DELETE ${deletePath}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp('/bedrock-agentcore/agents');
      const table = await screen.findByRole('table', { name: 'Harnesses' });
      expect(within(table).getByRole('link', { name: HARNESS_NAME })).toHaveAttribute(
        'href',
        DETAILS,
      );
      expect(screen.getByText('You deployed no agents.')).toBeVisible();

      // Act
      await user.click(screen.getByRole('radio', { name: `Select ${HARNESS_NAME}` }));
      await user.click(screen.getByRole('button', { name: 'Delete harness' }));
      const dialog = await screen.findByRole('dialog', { name: `Delete ${HARNESS_NAME}?` });
      expect(
        await within(dialog).findByText(/^The service made the memory harness_support-abcdefghij/),
      ).toBeVisible();
      await user.click(within(dialog).getByRole('checkbox', { name: /Also delete the managed/ }));
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText(`Harness ${HARNESS_NAME} deleted.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', deletePath)).toHaveLength(1);
      expect(await screen.findByText("You don't have any agents yet")).toBeVisible();
    });
  });

  describe('details', () => {
    it('should show the agent loop and the tools', async () => {
      mockApi(HARNESS_ROUTE);
      renderApp(DETAILS);
      expect(await screen.findByRole('heading', { level: 1, name: HARNESS_NAME })).toBeVisible();
      expect(screen.getByText(MODEL_ID)).toBeVisible();
      expect(screen.getByText('Managed memory (harness_support-abcdefghij)')).toBeVisible();
      const tools = screen.getByRole('table', { name: 'Tools' });
      expect(
        within(tools).getByRole('row', { name: /browser Browser AWS built-in/ }),
      ).toBeVisible();
      expect(within(tools).getByRole('row', { name: /weather Inline function -/ })).toBeVisible();
      expect(screen.getByText('This harness has no skills.')).toBeVisible();
      expect(screen.getByText('This harness has no hooks.')).toBeVisible();
      expect(screen.getByText('Public')).toBeVisible();
    });

    it('should show the skills, the hooks and the VPC', async () => {
      const vpc = { subnetIds: [SUBNET_ID], securityGroupIds: [SECURITY_GROUP_ID] };
      const harness = createHarness({ skills: SKILLS, hooks: HOOKS, networkMode: 'VPC', vpc });
      mockApi({ [API.harness]: { body: { harness } } });
      renderApp(DETAILS);
      const skills = await screen.findByRole('table', { name: 'Skills' });
      for (const name of [
        'Amazon S3 s3://lc-skills/sum/ -',
        'Git repository https://git.example.com/skills.git, path sum lc-git, user name lc',
        'Path in the runtime /opt/skills -',
        'AWS skills core-skills/*, more, skills/* -',
      ]) {
        expect(within(skills).getByRole('row', { name })).toBeVisible();
      }
      const hooks = screen.getByRole('table', { name: 'Hooks' });
      for (const name of [
        `guard Before an invocation Lambda function ${FUNCTION_ARN} 5 seconds Allow the step`,
        `log After an invocation SNS topic ${TOPIC_ARN} - -`,
        /^ask Before a tool call EventBridge event bus .*lc-bus - -$/,
        `audit After a tool call Lambda function ${FUNCTION_ARN} 30 seconds Deny the step`,
      ]) {
        expect(within(hooks).getByRole('row', { name })).toBeVisible();
      }
      expect(screen.getByText('The emulator reads only the skills in Amazon S3.')).toBeVisible();
      expect(
        screen.getByText(
          'The emulator never runs a hook after a tool call. The emulator sends nothing to SNS topics and EventBridge event buses.',
        ),
      ).toBeVisible();
      expect(screen.getByText(SUBNET_ID)).toBeVisible();
      expect(screen.getByText(SECURITY_GROUP_ID)).toBeVisible();
    });

    it('should say which memory stays when a harness is deleted without it', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        ...HARNESS_ROUTE,
        '/api/bedrock-agentcore/agent-runtimes': { body: { agentRuntimes: [] } },
        [API.harnesses]: { body: { harnesses: [] } },
        [`DELETE ${API.harness}`]: { status: 204 },
      });
      renderApp(DETAILS);
      await user.click(await screen.findByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: `Delete ${HARNESS_NAME}?` });
      await within(dialog).findByRole('checkbox', { name: /Also delete the managed/ });

      // Act
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText(
          'Harness support deleted. The memory harness_support-abcdefghij stays, with everything in it.',
        ),
      ).toBeVisible();
    });

    it('should not offer to delete the memory of a harness that has no managed one', async () => {
      const user = userEvent.setup();
      const memory = { type: 'EXISTING', arn: MEMORY_ARN } as const;
      mockApi({ [API.harness]: { body: { harness: createHarness({ memory }) } } });
      renderApp(DETAILS);
      await user.click(await screen.findByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: `Delete ${HARNESS_NAME}?` });
      await waitFor(() => expect(within(dialog).queryByText(/Loading the memory/)).toBeNull());
      expect(within(dialog).queryByRole('checkbox')).toBeNull();
    });

    it('should say when the harness does not exist', async () => {
      mockApi({
        [API.harness]: { status: 404, body: errorBody('ResourceNotFoundException', 'gone') },
      });
      renderApp(DETAILS);
      expect(await screen.findByText('Harness not found')).toBeVisible();
    });
  });

  describe('create', () => {
    it('should create a harness with a chosen model and tools', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...FORM_ROUTES,
        ...HARNESS_ROUTE,
        [`POST ${API.harnesses}`]: { status: 201, body: { harness: createHarness() } },
      });
      renderApp('/bedrock-agentcore/harnesses/create');
      await user.type(await screen.findByPlaceholderText('Enter harness name'), HARNESS_NAME);
      await user.click(screen.getByPlaceholderText('Choose or enter a model ID'));
      expect(await screen.findByRole('option', { name: /Nova Micro/ })).toBeVisible();
      expect(screen.queryByRole('option', { name: /Titan Image/ })).toBeNull();
      await user.click(screen.getByRole('option', { name: /Nova Micro/ }));
      await user.type(screen.getByPlaceholderText('Enter system prompt'), 'You help.');
      await user.click(screen.getByRole('button', { name: /^Tools/ }));
      await user.click(await screen.findByRole('option', { name: /Browser.*AWS built-in/ }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('radio', { name: /^No memory/ }));
      await user.click(screen.getByRole('radio', { name: 'Use an existing service role' }));
      await user.click(await screen.findByRole('button', { name: /Service role/ }));
      await user.click(await screen.findByRole('option', { name: /lc-agentcore-tools-role/ }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Create harness' }));

      // Assert
      expect(await screen.findByText(`Harness ${HARNESS_NAME} created.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.harnesses)).toEqual([
        {
          name: HARNESS_NAME,
          roleArn: SERVICE_ROLES.roles[0]?.arn,
          modelId: MODEL_ID,
          systemPrompt: 'You help.',
          tools: [{ type: 'agentcore_browser' }],
          skills: [],
          hooks: [],
          memory: { type: 'DISABLED' },
          network: { mode: 'PUBLIC' },
          maxIterations: 75,
          timeoutSeconds: 3600,
        },
      ]);
    });

    it('should name the missing fields and send nothing', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi(FORM_ROUTES);
      renderApp('/bedrock-agentcore/harnesses/create');
      await user.click(await screen.findByRole('button', { name: 'Create harness' }));
      expect(screen.getByText('Enter a harness name.')).toBeVisible();
      expect(screen.getByText('Choose or enter a model.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.harnesses)).toHaveLength(0);
    });
  });

  describe('edit', () => {
    it('should send the skills, hooks and network that the user adds', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...FORM_ROUTES,
        ...PICKER_ROUTES,
        ...HARNESS_ROUTE,
        [`PATCH ${API.harness}`]: { body: { harness: createHarness() } },
      });
      renderApp(`${DETAILS}/edit`);

      // Act: a skill
      await user.click(await screen.findByRole('button', { name: 'Add skill' }));
      await user.type(
        screen.getByRole('textbox', { name: 'S3 URI of skill 1' }),
        's3://lc-skills/sum/',
      );
      expect(
        screen.getByText(
          /^The service role needs s3:GetObject on arn:aws:s3:::lc-skills\/sum\/\* and s3:ListBucket on arn:aws:s3:::lc-skills\. /,
        ),
      ).toBeVisible();
      // A hook
      await user.click(screen.getByRole('button', { name: 'Add hook' }));
      await user.type(screen.getByPlaceholderText('Enter hook name'), 'guard');
      await user.click(screen.getByRole('button', { name: /^Event/ }));
      expect(await screen.findByRole('option', { name: 'Before a tool call' })).toBeVisible();
      expect(screen.queryByRole('option', { name: 'After a tool call' })).not.toBeInTheDocument();
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('combobox', { name: 'Lambda function' }));
      await user.click(await screen.findByRole('option', { name: /lc-guard/ }));
      await user.click(screen.getByRole('button', { name: /^Without a decision/ }));
      await user.click(await screen.findByRole('option', { name: 'Allow the step' }));
      // A VPC
      await user.click(screen.getByRole('radio', { name: /^VPC/ }));
      await user.click(screen.getByRole('button', { name: /^VPC/ }));
      await user.click(await screen.findByRole('option', { name: /vpc-a/ }));
      await user.click(screen.getByRole('button', { name: /^Subnets/ }));
      await user.click(await screen.findByRole('option', { name: /subnet-0a/ }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('button', { name: /^Security groups/ }));
      await user.click(await screen.findByRole('option', { name: /sg-0a/ }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText(`Harness ${HARNESS_NAME} updated.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness)).toEqual([
        {
          skills: [{ type: 'S3', uri: 's3://lc-skills/sum/' }],
          hooks: [
            {
              name: 'guard',
              event: 'BEFORE_INVOCATION',
              target: {
                type: 'LAMBDA',
                arn: FUNCTION_ARN,
                timeoutSeconds: 60,
                failureMode: 'allow',
              },
            },
          ],
          network: { mode: 'VPC', subnetIds: [SUBNET_ID], securityGroupIds: [SECURITY_GROUP_ID] },
          loaded: { skills: [], hooks: [], network: { networkMode: 'PUBLIC', vpc: null } },
        },
      ]);
    });

    it('should keep the skills and hooks that the form does not offer', async () => {
      // Arrange
      const user = userEvent.setup();
      const harness = createHarness({ skills: SKILLS, hooks: HOOKS });
      const fetchMock = mockApi({
        ...FORM_ROUTES,
        ...PICKER_ROUTES,
        [API.harness]: { body: { harness } },
        [`PATCH ${API.harness}`]: { body: { harness } },
      });
      renderApp(`${DETAILS}/edit`);

      // Act
      expect(
        await screen.findByText(/^Path in the runtime: \/opt\/skills\. The harness/),
      ).toBeVisible();
      expect(
        screen.getByText(/^log: After an invocation, SNS topic .*sends nothing/),
      ).toBeVisible();
      expect(
        screen.getByText(/^audit: After a tool call, .*emulator never runs one after a tool call/),
      ).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Remove skill 1' }));
      await user.click(screen.getByRole('button', { name: 'Remove hook 1' }));
      await user.click(screen.getByRole('button', { name: 'Add skill' }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(screen.getByText(/^Enter an S3 URI/)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness)).toHaveLength(0);
      await user.click(screen.getByRole('button', { name: 'Remove skill 4' }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText(`Harness ${HARNESS_NAME} updated.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness)).toEqual([
        {
          skills: SKILLS.slice(1),
          hooks: HOOKS.slice(1),
          loaded: { skills: SKILLS, hooks: HOOKS },
        },
      ]);
    });

    it('should let a new service role read the skills, also those that stay the same', async () => {
      // Arrange
      const user = userEvent.setup();
      const harness = createHarness({ skills: SKILLS });
      const role = { name: 'lc-new', arn: 'arn:aws:iam::000000000000:role/lc-new' };
      const fetchMock = mockApi({
        ...FORM_ROUTES,
        ...PICKER_ROUTES,
        [API.harness]: { body: { harness } },
        [`PATCH ${API.harness}`]: { body: { harness } },
        [`POST ${TOOLS_API.serviceRoles}`]: { status: 201, body: { role } },
      });
      renderApp(`${DETAILS}/edit`);

      // Act
      await user.click(
        await screen.findByRole('radio', { name: 'Create and use a new service role' }),
      );
      expect(screen.getByText(/^The new service role gets permission to read it/)).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText(`Harness ${HARNESS_NAME} updated.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', TOOLS_API.serviceRoles)).toEqual([
        {
          roleName: expect.stringContaining('AmazonBedrockAgentCoreHarnessRole'),
          skillS3Uris: ['s3://lc-skills/sum/'],
          permissionId: expect.any(String),
        },
      ]);
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness)).toEqual([
        { roleArn: role.arn, loaded: { skills: SKILLS } },
      ]);
    });

    it('should refuse a skill at its field when a new role cannot get permission for it', async () => {
      // Arrange
      const user = userEvent.setup();
      const harness = createHarness({ skills: [{ type: 'S3', uri: 's3://lc-skills/a*/' }] });
      const fetchMock = mockApi({
        ...FORM_ROUTES,
        ...PICKER_ROUTES,
        [API.harness]: { body: { harness } },
      });
      renderApp(`${DETAILS}/edit`);

      // Act
      await user.click(
        await screen.findByRole('radio', { name: 'Create and use a new service role' }),
      );
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(screen.getByText(/^A new service role can't get permission/)).toBeVisible();
      expect(screen.queryByText(/^The new service role gets permission/)).not.toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', TOOLS_API.serviceRoles)).toHaveLength(0);
    });

    it('should let a new service role read a skill that was added elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const added: HarnessSkill = { type: 'S3', uri: 's3://lc-skills/theirs/' };
      const role = { name: 'lc-new', arn: 'arn:aws:iam::000000000000:role/lc-new' };
      const rolePath = `${TOOLS_API.serviceRoles}/lc-new`;
      const fetchMock = mockApi({
        ...FORM_ROUTES,
        ...PICKER_ROUTES,
        ...changedElsewhere({
          read: API.harness,
          save: `PATCH ${API.harness}`,
          before: { harness: createHarness({ skills: SKILLS }) },
          after: { harness: createHarness({ skills: [...SKILLS, added] }) },
          saved: { status: 200, body: { harness: createHarness() } },
        }),
        [`POST ${TOOLS_API.serviceRoles}`]: { status: 201, body: { role } },
        [`${rolePath}/usage`]: { body: { inUse: false } },
        [`DELETE ${rolePath}`]: { status: 204 },
      });
      renderApp(`${DETAILS}/edit`);
      await user.click(
        await screen.findByRole('radio', { name: 'Create and use a new service role' }),
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(
        await screen.findByText('The harness changed since you opened this page'),
      ).toBeVisible();
      expect(screen.getByRole('textbox', { name: 'S3 URI of skill 5' })).toHaveValue(added.uri);
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText(`Harness ${HARNESS_NAME} updated.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', TOOLS_API.serviceRoles)).toMatchObject([
        { skillS3Uris: ['s3://lc-skills/sum/'] },
        { skillS3Uris: ['s3://lc-skills/sum/', added.uri] },
      ]);
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness)).toEqual([
        { roleArn: role.arn, loaded: { skills: SKILLS } },
        { roleArn: role.arn, loaded: { skills: [...SKILLS, added] } },
      ]);
    });

    it('should send only the changed limit', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...FORM_ROUTES,
        ...HARNESS_ROUTE,
        [`PATCH ${API.harness}`]: { body: { harness: createHarness() } },
      });
      renderApp(`${DETAILS}/edit`);

      // Act
      const iterations = await screen.findByRole('textbox', { name: 'Maximum iterations' });
      fireEvent.change(iterations, { target: { value: '5' } });
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText(`Harness ${HARNESS_NAME} updated.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness)).toEqual([{ maxIterations: 5 }]);
    });

    it('should send nothing when nothing was changed', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({ ...FORM_ROUTES, ...HARNESS_ROUTE });
      renderApp(`${DETAILS}/edit`);
      await user.click(await screen.findByRole('button', { name: 'Save changes' }));
      expect(await screen.findByRole('button', { name: 'Test Harness' })).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness)).toHaveLength(0);
    });

    it('should say that the managed memory stays when the harness gets none', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...FORM_ROUTES,
        ...HARNESS_ROUTE,
        [`PATCH ${API.harness}`]: { body: { harness: createHarness() } },
      });
      renderApp(`${DETAILS}/edit`);
      const memoryId = 'harness_support-abcdefghij';
      const stays = `The memory ${memoryId} stays, with everything in it.`;

      // Act
      await user.click(
        await screen.findByRole('radio', {
          name: 'No memory',
          description: `Sessions are not remembered. ${stays}`,
        }),
      );
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText(`Harness support updated. ${stays}`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness)).toMatchObject([
        { memory: { type: 'DISABLED' } },
      ]);
    });

    it('should offer the memory that an earlier choice left behind', async () => {
      // Arrange
      const user = userEvent.setup();
      const harness = createHarness({ memory: { type: 'DISABLED', arn: null } });
      const memoryOf = (id: string, name: string, createdAt: string) => ({
        id,
        name,
        createdAt,
        arn: `arn:aws:bedrock-agentcore:us-east-1:000000000000:memory/${id}`,
        status: 'ACTIVE',
      });
      const memories = [
        memoryOf('harness_support-older00000', 'harness_support', '2026-12-01T10:00:00.000Z'),
        memoryOf('harness_support-newer00000', 'harness_support', '2026-12-02T10:00:00.000Z'),
        memoryOf('harness_other-abcdefghij', 'harness_other', '2026-12-03T10:00:00.000Z'),
      ];
      const fetchMock = mockApi({
        ...FORM_ROUTES,
        '/api/bedrock-agentcore/memories': { body: { memories } },
        [API.harness]: { body: { harness } },
        [`PATCH ${API.harness}`]: { body: { harness } },
      });
      renderApp(`${DETAILS}/edit`);

      // Act
      await user.click(await screen.findByRole('radio', { name: 'Managed memory' }));
      expect(
        await screen.findByText('The memory harness_support-newer00000 is still there'),
      ).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Use this memory' }));
      expect(screen.getByRole('radio', { name: 'Existing memory' })).toBeChecked();
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText('Harness support updated.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness)).toMatchObject([
        { memory: { type: 'EXISTING', arn: memories[1]?.arn } },
      ]);
    });

    it('should keep the typed prompt when it changed elsewhere and save it then', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...FORM_ROUTES,
        ...changedElsewhere({
          read: API.harness,
          save: `PATCH ${API.harness}`,
          before: { harness: createHarness() },
          after: { harness: createHarness({ systemPrompt: 'Theirs' }) },
          saved: { status: 200, body: { harness: createHarness() } },
        }),
      });
      renderApp(`${DETAILS}/edit`);
      const prompt = await screen.findByPlaceholderText('Enter system prompt');

      // Act
      fireEvent.change(prompt, { target: { value: 'Mine' } });
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(
        await screen.findByText('The harness changed since you opened this page'),
      ).toBeVisible();
      expect(screen.getByText('System prompt: Theirs')).toBeVisible();
      expect(prompt).toHaveValue('Mine');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText(`Harness ${HARNESS_NAME} updated.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness)).toEqual([
        { systemPrompt: 'Mine', loaded: { systemPrompt: 'You help.' } },
        { systemPrompt: 'Mine', loaded: { systemPrompt: 'Theirs' } },
      ]);
    });

    it('should not send an emptied limit that somebody else set meanwhile', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...FORM_ROUTES,
        ...changedElsewhere({
          read: API.harness,
          save: `PATCH ${API.harness}`,
          before: { harness: createHarness({ maxTokens: null }) },
          after: { harness: createHarness({ maxTokens: 700, systemPrompt: 'Theirs' }) },
        }),
      });
      renderApp(`${DETAILS}/edit`);
      const prompt = await screen.findByPlaceholderText('Enter system prompt');
      fireEvent.change(prompt, { target: { value: 'Mine' } });
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      await screen.findByText('The harness changed since you opened this page');
      const maxTokens = screen.getByRole('textbox', { name: /^Maximum tokens/ });
      expect(maxTokens).toHaveValue('700');

      // Act
      await user.clear(maxTokens);
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(screen.getByText('The maximum can be changed but not removed.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness)).toHaveLength(1);
    });
  });

  describe('Playground', () => {
    it('should open the chat with the selected harness', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ ...HARNESS_ROUTE, [API.harnesses]: { body: { harnesses: [harnessSummary()] } } });
      renderApp(PLAYGROUND);
      expect(await screen.findByText('Welcome to Playground')).toBeVisible();
      expect(document.title).toBe('Playground | Amazon Bedrock AgentCore | us-east-1');
      expect(screen.getByRole('button', { name: 'Test Harness' })).toBeDisabled();

      // Act
      await user.click(screen.getByRole('button', { name: /Harness Select a Harness/ }));
      await user.click(await screen.findByRole('option', { name: HARNESS_NAME }));
      await user.click(screen.getByRole('button', { name: 'Test Harness' }));

      // Assert
      expect(await screen.findByRole('textbox', { name: 'Message' })).toBeVisible();
      expect(screen.getByText(/The emulator runs no language model/)).toBeVisible();
    });

    it('should answer a tool request in the same session', async () => {
      // Arrange
      const user = userEvent.setup();
      const usage = { inputTokens: 3, outputTokens: 7 };
      const toolUse = {
        type: 'TOOL_USE',
        toolUseId: 'use-1',
        name: 'weather',
        input: '{"a":1}',
        isDenied: false,
      };
      let requests = 0;
      const fetchMock = mockApi({
        ...HARNESS_ROUTE,
        [`POST ${API.invocations}`]: () => {
          requests += 1;
          const parts = requests === 1 ? [toolUse] : [{ type: 'TEXT', text: 'It is sunny.' }];
          return { body: { answer: { parts, stopReason: 'end_turn', ...usage } } };
        },
      });
      renderApp(`${PLAYGROUND}?harness=${HARNESS_ID}`);

      // Act
      await user.type(await screen.findByRole('textbox', { name: 'Message' }), 'Weather?');
      await user.click(screen.getByRole('button', { name: 'Send message' }));
      const result = await screen.findByRole('textbox', { name: /^Result of weather/ });
      expect(screen.getByLabelText('Input of weather')).toHaveTextContent('"a": 1');
      await waitFor(() => expect(result).toHaveFocus());
      await user.type(result, 'Sunny');
      await user.click(screen.getByRole('button', { name: 'Send result' }));

      // Assert
      expect(await screen.findByText('It is sunny.')).toBeVisible();
      const [first, second] = getRequestBodies(fetchMock, 'POST', API.invocations) as {
        sessionId: string;
      }[];
      expect(first).toEqual({ sessionId: expect.any(String), text: 'Weather?' });
      expect(second).toEqual({
        sessionId: first?.sessionId,
        toolResults: [{ toolUseId: 'use-1', text: 'Sunny' }],
      });
      expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('');
      await waitFor(() => expect(screen.getByRole('textbox', { name: 'Message' })).toHaveFocus());
    });

    it('should show what the hooks decided and ask for no result of a denied tool', async () => {
      // Arrange
      const user = userEvent.setup();
      const allowed = { event: 'BEFORE_INVOCATION', decision: 'allow', reason: null };
      const denied = { event: 'BEFORE_TOOL_CALL', decision: 'deny', reason: 'Not today' };
      const toolUse = { toolUseId: 'use-1', name: 'weather', input: '{}', isDenied: true };
      const parts = [
        { type: 'HOOK', name: 'guard', ...allowed },
        { type: 'TOOL_USE', ...toolUse },
        { type: 'HOOK', name: 'ask', ...denied },
        { type: 'TEXT', text: 'No tool then.' },
      ];
      mockApi({
        ...HARNESS_ROUTE,
        [`POST ${API.invocations}`]: {
          body: { answer: { parts, stopReason: 'end_turn', inputTokens: 1, outputTokens: 2 } },
        },
      });
      renderApp(`${PLAYGROUND}?harness=${HARNESS_ID}`);

      // Act
      await user.type(await screen.findByRole('textbox', { name: 'Message' }), 'Weather?');
      await user.click(screen.getByRole('button', { name: 'Send message' }));

      // Assert
      expect(await screen.findByText('No tool then.')).toBeVisible();
      expect(screen.getByText('Hook guard (Before an invocation): allowed')).toBeVisible();
      expect(screen.getByText('Hook ask (Before a tool call): denied - Not today')).toBeVisible();
      expect(screen.queryByRole('textbox', { name: /^Result of weather/ })).toBeNull();
      expect(screen.getByRole('textbox', { name: 'Message' })).toBeVisible();
    });

    it('should put the focus into the message field after an answer in words', async () => {
      // Arrange
      const user = userEvent.setup();
      const parts = [{ type: 'TEXT', text: 'Hello to you.' }];
      mockApi({
        ...HARNESS_ROUTE,
        [`POST ${API.invocations}`]: {
          body: { answer: { parts, stopReason: 'end_turn', inputTokens: 1, outputTokens: 2 } },
        },
      });
      renderApp(`${PLAYGROUND}?harness=${HARNESS_ID}`);
      const message = await screen.findByRole('textbox', { name: 'Message' });
      await user.type(message, 'Hello');

      // Act
      await user.click(screen.getByRole('button', { name: 'Send message' }));

      // Assert: the send button stays, but the empty field disables it
      expect(await screen.findByText('Hello to you.')).toBeVisible();
      await waitFor(() => expect(message).toHaveFocus());
    });

    it('should keep the message when the harness cannot answer', async () => {
      const user = userEvent.setup();
      mockApi({
        ...HARNESS_ROUTE,
        [`POST ${API.invocations}`]: {
          status: 400,
          body: errorBody('ValidationException', 'No model is configured for this harness.'),
        },
      });
      renderApp(`${PLAYGROUND}?harness=${HARNESS_ID}`);
      const message = await screen.findByRole('textbox', { name: 'Message' });
      await user.type(message, 'Hello');
      await user.click(screen.getByRole('button', { name: 'Send message' }));
      expect(await screen.findByText('No model is configured for this harness.')).toBeVisible();
      expect(message).toHaveValue('Hello');
    });
  });
});
