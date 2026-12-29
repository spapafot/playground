import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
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
const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:lc-topic';
/** What the lists of functions and of the VPC read. */
const PICKER_ROUTES = {
  ...NETWORK_ROUTES,
  '/api/lambda/functions': {
    body: { functions: [{ functionName: 'lc-guard', functionArn: FUNCTION_ARN, runtime: null }] },
  },
};
const HARNESS_ROUTE = { [API.harness]: { body: { harness: createHarness() } } };

async function openDeleteDialog(user: UserEvent): Promise<HTMLElement> {
  await user.click(await screen.findByRole('button', { name: 'More actions' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
  return screen.findByRole('dialog', { name: `Delete ${HARNESS_NAME}?` });
}

/** Adds a skill in its side panel, which stays open while the URI is wrong. */
async function addSkill(user: UserEvent, uri: string): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Add skill' }));
  const panel = screen.getByRole('region', { name: 'Add skill' });
  await user.click(within(panel).getByRole('button', { name: 'Add S3 URL' }));
  await user.type(within(panel).getAllByRole('searchbox').at(-1) as HTMLElement, uri);
  await user.click(within(panel).getByRole('button', { name: 'Save' }));
}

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
      await user.type(
        within(dialog).getByRole('textbox', {
          name: 'To confirm deletion, type the agent name or "delete".',
        }),
        HARNESS_NAME,
      );
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText(`Harness ${HARNESS_NAME} deleted.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', deletePath)).toHaveLength(1);
      expect(await screen.findByText("You don't have any agents yet")).toBeVisible();
    });
  });

  describe('details', () => {
    it('should show the model, the memory and the tools', async () => {
      const inference = { temperature: 0.5, topP: null, maxTokens: 9, additionalParams: { k: 5 } };
      mockApi({ [API.harness]: { body: { harness: createHarness({ inference }) } } });
      renderApp(DETAILS);
      expect(await screen.findByRole('heading', { level: 1, name: HARNESS_NAME })).toBeVisible();
      expect(screen.getByText(MODEL_ID)).toBeVisible();
      expect(screen.getByText('Temperature: 0.5, Max. tokens: 9, k: 5')).toBeVisible();
      expect(screen.getByText('Managed by Harness')).toBeVisible();
      expect(screen.getByRole('link', { name: 'harness_support-abcdefghij' })).toHaveAttribute(
        'href',
        '/bedrock-agentcore/memory/harness_support-abcdefghij',
      );
      expect(screen.getByRole('link', { name: 'lc-agentcore-tools-role' })).toBeVisible();
      expect(screen.getByText('All tools (*)')).toBeVisible();
      expect(screen.getByText('1 hour')).toBeVisible();
      const tools = screen.getByRole('table', { name: 'Tools' });
      expect(
        within(tools).getByRole('row', { name: /browser Browser AWS built-in/ }),
      ).toBeVisible();
      expect(within(tools).getByRole('row', { name: /weather Inline function -/ })).toBeVisible();
      expect(screen.getByText('No skills configured')).toBeVisible();
      expect(screen.getByText('No lifecycle hooks configured')).toBeVisible();
      expect(screen.getByText('Public')).toBeVisible();
    });

    it('should show the skills, the hooks and the VPC', async () => {
      const vpc = { subnetIds: [SUBNET_ID], securityGroupIds: [SECURITY_GROUP_ID] };
      const harness = createHarness({ skills: SKILLS, hooks: HOOKS, networkMode: 'VPC', vpc });
      mockApi({ [API.harness]: { body: { harness } } });
      renderApp(DETAILS);
      const skills = await screen.findByRole('table', { name: 'Skills' });
      for (const name of [
        's3://lc-skills/sum/ S3 - - -',
        /^https:\/\/git\.example\.com\/skills\.git Git sum arn:\S+\/lc-git lc$/,
        '/opt/skills Skills path (in container) - - -',
        'core-skills/*, more, skills/* AWS Skills - - -',
      ]) {
        expect(within(skills).getByRole('row', { name })).toBeVisible();
      }
      const hooks = screen.getByRole('table', { name: 'Lifecycle hooks' });
      for (const name of [
        `Before an invocation Lambda guard ${FUNCTION_ARN} 5 Allow the step`,
        `After an invocation SNS log ${TOPIC_ARN} - -`,
        /^Before a tool call EventBridge ask .*lc-bus - -$/,
        `After a tool call Lambda audit ${FUNCTION_ARN} 30 Deny the step`,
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
      const dialog = await openDeleteDialog(user);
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
      const dialog = await openDeleteDialog(user);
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
      const name = await screen.findByRole('textbox', { name: 'Name' });
      expect(name).toHaveDisplayValue(/^harness_[a-z0-9]+$/);
      fireEvent.change(name, { target: { value: HARNESS_NAME } });
      await user.click(screen.getByRole('button', { name: 'Change model' }));
      const models = await screen.findByRole('dialog', { name: 'Select model' });
      await user.click(await within(models).findByRole('option', { name: 'Amazon' }));
      expect(within(models).queryByText(/Titan Image/)).not.toBeInTheDocument();
      await user.click(within(models).getByRole('option', { name: /^Nova Micro/ }));
      await user.click(within(models).getByRole('button', { name: 'Apply' }));
      await user.type(screen.getByRole('textbox', { name: /^System prompt/ }), 'You help.');
      await user.click(screen.getByRole('checkbox', { name: 'Browser tool' }));
      await user.click(screen.getByRole('button', { name: /^Browser tool/ }));
      await user.click(await screen.findByRole('option', { name: /Browser.*AWS built-in/ }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('checkbox', { name: 'Enable Memory' }));
      await user.click(screen.getByRole('radio', { name: 'Use another role' }));
      await user.click(await screen.findByRole('button', { name: /Service role/ }));
      await user.click(await screen.findByRole('option', { name: /lc-agentcore-tools-role/ }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Create Harness' }));

      // Assert
      expect(
        await screen.findByText(`${HARNESS_NAME}, Version 1 was successfully created.`),
      ).toBeVisible();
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

    it('should open the closed sections with a wrong value and leave them open', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(FORM_ROUTES);
      renderApp('/bedrock-agentcore/harnesses/create');
      const field = await screen.findByRole('textbox', { name: 'Max Iterations' });
      const enter = (value: string) => fireEvent.change(field, { target: { value } });
      const isOpen = (names: RegExp[]) =>
        names.map((name) => screen.getByRole('button', { name }).getAttribute('aria-expanded'));
      const wrong = [/^Memory - optional/, /^Advanced configurations/, /^Permissions/];
      const right = [/^Tools - optional/, /^Skills - optional/, /^Lifecycle hooks - optional/];
      expect(isOpen([...wrong, ...right])).toEqual(Array(6).fill('false'));
      await user.click(screen.getByRole('radio', { name: /^Use existing Memory resource/ }));
      await user.click(screen.getByRole('radio', { name: 'Use another role' }));
      enter('0');

      // Act and assert
      await user.click(screen.getByRole('button', { name: 'Create Harness' }));
      expect(isOpen(wrong)).toEqual(['true', 'true', 'true']);
      expect(isOpen(right)).toEqual(['false', 'false', 'false']);
      enter('5');
      expect(isOpen(wrong)).toEqual(['true', 'true', 'true']);
    });

    it('should name the missing fields and send nothing', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi(FORM_ROUTES);
      renderApp('/bedrock-agentcore/harnesses/create');
      await user.clear(await screen.findByRole('textbox', { name: 'Name' }));
      await user.click(screen.getByRole('button', { name: 'Create Harness' }));
      expect(screen.getByText('Enter a harness name.')).toBeVisible();
      expect(screen.getByText('Choose a model.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.harnesses)).toHaveLength(0);
    });

    it('should drop the tools of a type that is switched off', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(FORM_ROUTES);
      renderApp('/bedrock-agentcore/harnesses/create');
      const gateway = await screen.findByRole('checkbox', { name: 'Gateway' });
      await user.click(gateway);
      expect(
        screen.getByText('The harness gets this tool only when you select one.'),
      ).toBeVisible();
      await user.click(screen.getByRole('button', { name: /^Gateway/ }));
      await user.click(await screen.findByRole('option', { name: /lc-agentcore-tools-gw/ }));
      await user.keyboard('{Escape}');
      expect(screen.getByRole('button', { name: /^Remove / })).toBeVisible();

      // Act
      await user.click(gateway);
      await user.click(gateway);

      // Assert
      expect(gateway).toBeChecked();
      expect(screen.queryByRole('button', { name: /^Remove / })).not.toBeInTheDocument();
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
      await addSkill(user, 's3://lc-skills/sum/');
      expect(screen.getByText('S3: s3://lc-skills/sum/')).toBeVisible();
      expect(
        screen.getByText(
          /^The service role needs s3:GetObject on arn:aws:s3:::lc-skills\/sum\/\* and s3:ListBucket on arn:aws:s3:::lc-skills\. /,
        ),
      ).toBeVisible();
      // A hook
      await user.click(screen.getByRole('button', { name: 'Add lifecycle hook' }));
      await user.click(screen.getByRole('button', { name: 'Add Lambda hook' }));
      await user.type(screen.getByPlaceholderText('Enter hook name'), 'guard');
      await user.click(screen.getByRole('button', { name: /^Event type/ }));
      expect(await screen.findByRole('option', { name: 'Before a tool call' })).toBeVisible();
      expect(screen.queryByRole('option', { name: 'After a tool call' })).not.toBeInTheDocument();
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('combobox', { name: 'Lambda function' }));
      await user.click(await screen.findByRole('option', { name: /lc-guard/ }));
      await user.click(screen.getByRole('button', { name: /^Failure mode decision/ }));
      await user.click(await screen.findByRole('option', { name: 'Allow the step' }));
      await user.click(screen.getByRole('button', { name: 'Save' }));
      expect(
        screen.getByText(/^guard: Before an invocation, Lambda .*, 60 seconds, Allow the step$/),
      ).toBeVisible();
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
      await user.click(screen.getByRole('button', { name: 'Update Harness' }));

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
      expect(await screen.findByText('Skills path (in container): /opt/skills')).toBeVisible();
      expect(
        screen.getAllByText("The harness keeps this skill, but the emulator doesn't read it."),
      ).toHaveLength(3);
      expect(screen.getByText(/^log: After an invocation, SNS /)).toBeVisible();
      expect(screen.getAllByText(/the emulator sends nothing to its target/)).toHaveLength(2);
      expect(screen.getByText(/the emulator never runs one after a tool call/)).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Remove skill 1' }));
      await user.click(screen.getByRole('button', { name: 'Remove hook 1' }));
      await addSkill(user, 'no URI');
      const panel = screen.getByRole('region', { name: 'Add skill' });
      expect(within(panel).getByText(/^Enter an S3 URI/)).toBeVisible();
      await user.click(within(panel).getByRole('button', { name: 'Remove S3 URI 4' }));
      await user.click(within(panel).getByRole('button', { name: 'Save' }));
      await user.click(screen.getByRole('button', { name: 'Update Harness' }));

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
      await user.click(await screen.findByRole('radio', { name: 'Create default role' }));
      expect(screen.getByText(/^The new service role gets permission to read it/)).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Update Harness' }));

      // Assert
      expect(await screen.findByText(`Harness ${HARNESS_NAME} updated.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', TOOLS_API.serviceRoles)).toEqual([
        {
          roleName: expect.stringContaining('AmazonBedrockAgentCoreHarnessDefaultServiceRole-'),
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
      await user.click(await screen.findByRole('radio', { name: 'Create default role' }));
      await user.click(screen.getByRole('button', { name: 'Update Harness' }));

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
      await user.click(await screen.findByRole('radio', { name: 'Create default role' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Update Harness' }));
      expect(
        await screen.findByText('The harness changed since you opened this page'),
      ).toBeVisible();
      expect(screen.getByText(`S3: ${added.uri}`)).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Update Harness' }));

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

    it('should add a skill to the list that was renewed while the panel was open', async () => {
      // Arrange
      const user = userEvent.setup();
      const skill = (folder: string): HarnessSkill => ({
        type: 'S3',
        uri: `s3://lc-skills/${folder}/`,
      });
      const [stored, theirs, mine] = [skill('stored'), skill('theirs'), skill('mine')];
      const before = createHarness({ skills: [stored] });
      let refuse: (response: { status: number; body: unknown }) => void = () => undefined;
      const refusal = new Promise<{ status: number; body: unknown }>((resolve) => {
        refuse = resolve;
      });
      let saves = 0;
      const fetchMock = mockApi({
        ...FORM_ROUTES,
        ...PICKER_ROUTES,
        [API.harness]: () => ({
          body: { harness: saves > 0 ? createHarness({ skills: [stored, theirs] }) : before },
        }),
        [`PATCH ${API.harness}`]: () => {
          saves += 1;
          return saves === 1 ? refusal : { body: { harness: before } };
        },
      });
      renderApp(`${DETAILS}/edit`);
      const prompt = await screen.findByRole('textbox', { name: /^System prompt/ });
      fireEvent.change(prompt, { target: { value: 'Mine' } });

      // Act: the answer of the first save comes while the panel is open
      await user.click(screen.getByRole('button', { name: 'Update Harness' }));
      await user.click(screen.getByRole('button', { name: 'Add skill' }));
      const panel = within(screen.getByRole('region', { name: 'Add skill' }));
      await user.click(panel.getByRole('button', { name: 'Add S3 URL' }));
      refuse({ status: 409, body: errorBody('ChangedSinceOpened', 'It changed.') });
      await screen.findByText('The harness changed since you opened this page');
      const fields = panel.getAllByRole<HTMLInputElement>('searchbox');
      expect(fields.map(({ value }) => value)).toEqual([
        's3://lc-skills/stored/',
        's3://lc-skills/theirs/',
        '',
      ]);
      fireEvent.change(fields.at(-1) as HTMLElement, { target: { value: 's3://lc-skills/mine/' } });
      await user.click(panel.getByRole('button', { name: 'Save' }));
      await user.click(screen.getByRole('button', { name: 'Update Harness' }));

      // Assert
      expect(await screen.findByText(`Harness ${HARNESS_NAME} updated.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness).at(-1)).toMatchObject({
        skills: [stored, theirs, mine],
        loaded: { skills: [stored, theirs] },
      });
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
      const iterations = await screen.findByRole('textbox', { name: 'Max Iterations' });
      fireEvent.change(iterations, { target: { value: '5' } });
      await user.click(screen.getByRole('button', { name: 'Update Harness' }));

      // Assert
      expect(await screen.findByText(`Harness ${HARNESS_NAME} updated.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness)).toEqual([{ maxIterations: 5 }]);
    });

    it('should send nothing when nothing was changed', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({ ...FORM_ROUTES, ...HARNESS_ROUTE });
      renderApp(`${DETAILS}/edit`);
      await user.click(await screen.findByRole('button', { name: 'Update Harness' }));
      expect(await screen.findByRole('button', { name: 'Test agent' })).toBeVisible();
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
      await user.click(await screen.findByRole('checkbox', { name: 'Enable Memory' }));
      expect(screen.getByText(stays)).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Update Harness' }));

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
      await user.click(await screen.findByRole('checkbox', { name: 'Enable Memory' }));
      expect(
        await screen.findByText('The memory harness_support-newer00000 is still there'),
      ).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Use this memory' }));
      expect(screen.getByRole('radio', { name: 'Use existing Memory resource' })).toBeChecked();
      await user.click(screen.getByRole('button', { name: 'Update Harness' }));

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
      const prompt = await screen.findByRole('textbox', { name: /^System prompt/ });

      // Act
      fireEvent.change(prompt, { target: { value: 'Mine' } });
      await user.click(screen.getByRole('button', { name: 'Update Harness' }));
      expect(
        await screen.findByText('The harness changed since you opened this page'),
      ).toBeVisible();
      expect(screen.getByText('System prompt: Theirs')).toBeVisible();
      expect(prompt).toHaveValue('Mine');
      await user.click(screen.getByRole('button', { name: 'Update Harness' }));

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
      const prompt = await screen.findByRole('textbox', { name: /^System prompt/ });
      fireEvent.change(prompt, { target: { value: 'Mine' } });
      await user.click(screen.getByRole('button', { name: 'Update Harness' }));
      await screen.findByText('The harness changed since you opened this page');
      const maxTokens = screen.getByRole('textbox', { name: 'Max tokens' });
      expect(maxTokens).toHaveValue('700');

      // Act
      await user.clear(maxTokens);
      await user.click(screen.getByRole('button', { name: 'Update Harness' }));

      // Assert
      expect(screen.getByText('The maximum can be changed but not removed.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.harness)).toHaveLength(1);
    });
  });
});
