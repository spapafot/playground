import { describe, expect, it } from 'vitest';

import type { DurationValue } from '../../../utils/duration';
import { replacedValues } from '../../../utils/edited-form';
import {
  describeHarness,
  harnessChanges,
  type HarnessFormValues,
  harnessValuesFrom,
  newHarnessValues,
  reapplyHarnessEdits,
  toCreateInput,
  validateHarness,
  validateHarnessChanges,
} from './harness-form';
import {
  createHarness,
  FUNCTION_ARN,
  HOOKS,
  MEMORY_ARN,
  MODEL_ID,
  SKILLS,
} from './harness-test-data';
import type { Harness, HarnessHook, HarnessSkill } from './harness-types';
import { hookValues, NEW_HOOK } from './hook-values';
import { NEW_SKILL } from './skill-values';

const VPC = { subnetIds: ['subnet-1'], securityGroupIds: ['sg-1'] };

/** The form after a refused save, and what its alert names. */
function afterRefusal(opened: Harness, edited: HarnessFormValues, stored: Harness) {
  const [first, reopened] = [harnessValuesFrom(opened), harnessValuesFrom(stored)];
  const values = reapplyHarnessEdits(first, edited, reopened);
  const [before, now, shown] = [first, reopened, values].map(describeHarness);
  return { values, replaced: replacedValues(before ?? {}, now ?? {}, shown ?? {}) };
}

describe('harness form', () => {
  it('should build the request of a new harness', () => {
    const values = {
      ...newHarnessValues('support', 'role'),
      modelId: MODEL_ID,
      toolKeys: ['agentcore_browser:', 'agentcore_gateway:orders-a1b2c3d4e5'],
      memoryType: 'EXISTING' as const,
      memoryArn: MEMORY_ARN,
    };
    expect(toCreateInput(values)).toEqual({
      name: 'support',
      role: { mode: 'new', roleName: 'role' },
      modelId: MODEL_ID,
      systemPrompt: '',
      tools: [
        { type: 'agentcore_browser' },
        { type: 'agentcore_gateway', id: 'orders-a1b2c3d4e5' },
      ],
      skills: [],
      hooks: [],
      memory: { type: 'EXISTING', arn: MEMORY_ARN },
      network: { mode: 'PUBLIC' },
      maxIterations: 75,
      timeoutSeconds: 3600,
    });
  });

  it('should send every kind of skill and hook as it is stored', () => {
    const opened = createHarness({ skills: SKILLS, hooks: HOOKS, networkMode: 'VPC', vpc: VPC });
    expect(toCreateInput(harnessValuesFrom(opened))).toMatchObject({
      skills: SKILLS,
      hooks: HOOKS,
      network: { mode: 'VPC', ...VPC },
    });
  });

  it('should name what is wrong in the skills, hooks and network', () => {
    const errors = validateHarness({
      ...newHarnessValues('', ''),
      skills: [
        NEW_SKILL,
        { ...NEW_SKILL, uri: 's3://Not_a_bucket/' },
        { ...NEW_SKILL, uri: 's3://lc-skills/sum/' },
        { uri: '', kept: { type: 'PATH', path: '' } },
      ],
      hooks: [
        hookValues(HOOKS[1] as HarnessHook),
        { ...NEW_HOOK, name: 'log', functionArn: FUNCTION_ARN },
        { ...NEW_HOOK, name: 'a b', functionArn: 'lc-guard', timeout: '901' },
      ],
      network: { mode: 'VPC', vpcId: '', subnetIds: [], securityGroupIds: [] },
    });
    const uri = expect.stringContaining('Enter an S3 URI');
    expect(errors.skills).toEqual([{ uri }, { uri }, {}, {}]);
    expect(errors.hooks).toEqual([
      {},
      { name: 'Another hook has this name.' },
      {
        name: expect.stringContaining('Up to 64 characters.'),
        functionArn: 'Choose a function or enter its ARN.',
        timeout: 'Enter a whole number from 1 to 900.',
      },
    ]);
    expect(errors.network?.vpcId).toBe('Choose a VPC.');
  });

  it('should check only the skills and hooks that the user changed', () => {
    const skills: HarnessSkill[] = [{ type: 'S3', uri: 's3://Old_bucket' }];
    const opened = harnessValuesFrom(createHarness({ skills, hooks: HOOKS }));
    const withOther = {
      ...opened,
      skills: [...opened.skills, { ...NEW_SKILL, uri: 's3://lc-skills/b/' }],
    };
    expect(validateHarnessChanges(withOther, opened).skills).toBeUndefined();
    const wrong = { ...opened, skills: [...opened.skills, NEW_SKILL] };
    expect(validateHarnessChanges(wrong, opened).skills?.map(({ uri }) => Boolean(uri))).toEqual([
      false,
      true,
    ]);
  });

  it('should not check a skill or hook that was added elsewhere while the form was open', () => {
    // Arrange
    const firstOpened = harnessValuesFrom(createHarness());
    const target = {
      type: 'LAMBDA' as const,
      arn: 'lc-guard',
      timeoutSeconds: 5,
      failureMode: null,
    };
    const opened = harnessValuesFrom(
      createHarness({
        skills: [{ type: 'S3', uri: 's3://Old_bucket' }],
        hooks: [{ name: 'theirs', event: 'BEFORE_INVOCATION', target }],
      }),
    );

    // Act
    const errors = validateHarnessChanges({ ...opened, systemPrompt: 'Mine' }, firstOpened, opened);

    // Assert
    expect(Object.values(errors).filter(Boolean)).toEqual([]);
  });

  it('should not check a single setting that was changed elsewhere while the form was open', () => {
    const firstOpened = harnessValuesFrom(createHarness({ maxIterations: 5, timeoutSeconds: 60 }));
    const opened = harnessValuesFrom(createHarness({ maxIterations: null, timeoutSeconds: null }));
    const errors = validateHarnessChanges({ ...opened, systemPrompt: 'Mine' }, firstOpened, opened);
    expect(Object.values(errors).filter(Boolean)).toEqual([]);
  });

  it('should name each skill that a new role cannot get permission for, also a stored one', () => {
    // Arrange
    const uris = ['s3://lc-skills/*/', 's3://lc-skills/a?/', 's3://lc-skills/${b}/'];
    const skills = [...uris, 's3://lc-skills/$c {d}/\u65e5/'].map((uri) => ({
      type: 'S3' as const,
      uri,
    }));
    const stored = harnessValuesFrom(createHarness({ skills: [...skills, ...SKILLS] }));
    const withNewRole = { ...stored, role: { mode: 'new' as const, roleName: 'lc-new' } };

    // Act
    const errors = validateHarnessChanges(withNewRole, stored);

    // Assert
    const uri = expect.stringMatching(/^A new service role can't get permission/);
    expect(errors.skills).toEqual([{ uri }, { uri }, { uri }, {}, ...SKILLS.map(() => ({}))]);
    const { role } = harnessValuesFrom(createHarness({ roleArn: `${MEMORY_ARN}-other` }));
    expect(validateHarnessChanges({ ...stored, role }, stored).skills).toBeUndefined();
  });

  it('should send the skills that a new role was made for, but not with an existing role', () => {
    const opened = createHarness({ skills: SKILLS });
    const values = harnessValuesFrom(opened);
    const role = { mode: 'new' as const, roleName: 'lc-new' };
    expect(harnessChanges(opened, { ...values, role })).toEqual({
      role,
      loaded: { skills: SKILLS },
    });
    const existing = { mode: 'existing' as const, roleArn: 'arn:aws:iam::000000000000:role/other' };
    expect(harnessChanges(opened, { ...values, role: existing })).toEqual({ role: existing });
  });

  it('should send a changed hook list and network with what they replace', () => {
    const opened = createHarness({ hooks: HOOKS, networkMode: 'VPC', vpc: VPC });
    const values = harnessValuesFrom(opened);
    const changes = harnessChanges(opened, {
      ...values,
      hooks: values.hooks.slice(1),
      network: { ...values.network, mode: 'PUBLIC' },
    });
    expect(changes).toEqual({
      hooks: HOOKS.slice(1),
      network: { mode: 'PUBLIC' },
      loaded: { hooks: HOOKS, network: { networkMode: 'VPC', vpc: VPC } },
    });
  });

  it('should name the skills, hooks and network from elsewhere that a save replaces', () => {
    // Arrange
    const opened = createHarness();
    const values = harnessValuesFrom(opened);
    const edited = {
      ...values,
      skills: [{ ...NEW_SKILL, uri: 's3://mine/' }],
      hooks: [{ ...NEW_HOOK, name: 'mine' }],
      network: { mode: 'VPC' as const, vpcId: 'vpc-1', ...VPC },
    };
    const stored = createHarness({
      skills: SKILLS.slice(0, 2),
      hooks: HOOKS.slice(0, 1),
      networkMode: 'VPC',
      vpc: { subnetIds: ['subnet-2'], securityGroupIds: ['sg-2'] },
    });

    // Act
    const { values: after, replaced } = afterRefusal(opened, edited, stored);

    // Assert
    expect(after).toMatchObject({
      skills: edited.skills,
      hooks: edited.hooks,
      network: edited.network,
    });
    expect(replaced).toEqual([
      {
        label: 'Skills',
        text: 'S3: s3://lc-skills/sum/; Git: https://git.example.com/skills.git, path sum, API key lc-git, user name lc',
      },
      {
        label: 'Lifecycle hooks',
        text: `guard: Before an invocation, Lambda ${FUNCTION_ARN}, 5 seconds, Allow the step`,
      },
      { label: 'Subnets', text: 'subnet-2' },
      { label: 'Security groups', text: 'sg-2' },
    ]);
  });

  it('should name what is missing or wrong in a new harness', () => {
    const errors = validateHarness({
      ...newHarnessValues('', ''),
      name: 'my-harness',
      memoryType: 'EXISTING',
      maxIterations: '0',
      maxTokens: 'many',
    });
    expect(errors).toMatchObject({
      name: expect.stringContaining('Start with a letter'),
      modelId: 'Choose a model.',
      memoryArn: 'Choose a memory.',
      maxIterations: 'Enter a whole number of 1 or more.',
      maxTokens: 'Enter a whole number of 1 or more.',
      timeout: undefined,
    });
  });

  it.each([
    ['480', 'minutes', undefined],
    ['481', 'minutes', 'Enter at most 480 minutes (8 hours).'],
    ['0', 'hours', 'Enter a whole number of 1 or more.'],
    ['', 'seconds', 'Enter a whole number of 1 or more.'],
  ] as const)('should check a timeout of "%s" %s', (amount, unit, message) => {
    const values = { ...newHarnessValues('support', 'role'), timeout: { amount, unit } };
    expect(validateHarness(values).timeout).toBe(message);
  });

  it('should send a changed timeout in seconds, but not the same time in another unit', () => {
    const harness = createHarness({ timeoutSeconds: 3600 });
    const values = harnessValuesFrom(harness);
    const changesFor = (timeout: DurationValue) => harnessChanges(harness, { ...values, timeout });
    expect(changesFor({ amount: '60', unit: 'minutes' })).toEqual({});
    expect(changesFor({ amount: '90', unit: 'minutes' })).toEqual({ timeoutSeconds: 5400 });
  });

  it('should send nothing for a harness that was only opened', () => {
    const harness = createHarness({ model: { provider: 'OPENAI', modelId: 'gpt-5' } });
    const values = harnessValuesFrom(harness);
    expect(harnessChanges(harness, values)).toEqual({});
    expect(Object.values(validateHarnessChanges(values, values)).filter(Boolean)).toEqual([]);
  });

  it('should send single tools, and the prompt and the memory with what they replace', () => {
    const harness = createHarness();
    const values = {
      ...harnessValuesFrom(harness),
      systemPrompt: 'Mine',
      toolKeys: ['inline_function:weather', 'agentcore_code_interpreter:'],
      memoryType: 'DISABLED' as const,
    };
    expect(harnessChanges(harness, values)).toEqual({
      systemPrompt: 'Mine',
      tools: { add: [{ type: 'agentcore_code_interpreter' }], remove: ['agentcore_browser:'] },
      memory: { type: 'DISABLED' },
      loaded: { systemPrompt: 'You help.', memory: harness.memory },
    });
  });

  it('should refuse to empty a stored token limit, which the service cannot take away', () => {
    const harness = createHarness({ maxTokens: 1000 });
    const values = harnessValuesFrom(harness);
    const errors = validateHarnessChanges({ ...values, maxTokens: '' }, values);
    expect(errors.maxTokens).toBe('The maximum can be changed but not removed.');
  });

  it('should tell which model the form was opened with and name another one', () => {
    const opened = createHarness();
    const values = { ...harnessValuesFrom(opened), modelId: 'mine' };
    const stored = createHarness({ model: { provider: 'OPENAI', modelId: 'gpt-theirs' } });
    expect(harnessChanges(opened, values)).toEqual({
      modelId: 'mine',
      loaded: { model: opened.model },
    });
    expect(afterRefusal(opened, values, stored).replaced).toEqual([
      { label: 'Model', text: 'gpt-theirs (OpenAI)' },
    ]);
  });

  it("should put the user's changes on top of a harness that was changed elsewhere", () => {
    const opened = createHarness();
    const values = {
      ...harnessValuesFrom(opened),
      systemPrompt: 'Mine',
      toolKeys: ['inline_function:weather'],
    };
    const stored = createHarness({
      systemPrompt: 'Theirs',
      maxIterations: 5,
      memory: { type: 'DISABLED', arn: null },
      tools: [
        ...opened.tools,
        { key: 'agentcore_gateway:g', type: 'agentcore_gateway', name: 'g', arn: null },
      ],
    });
    const { values: reapplied, replaced } = afterRefusal(opened, values, stored);
    expect(replaced).toEqual([{ label: 'System prompt', text: 'Theirs' }]);
    expect(reapplied).toMatchObject({
      systemPrompt: 'Mine',
      maxIterations: '5',
      memoryType: 'DISABLED',
      toolKeys: ['inline_function:weather', 'agentcore_gateway:g'],
    });
  });

  it('should keep the chosen memory and name the one that was connected elsewhere', () => {
    const opened = createHarness();
    const values = { ...harnessValuesFrom(opened), memoryType: 'DISABLED' as const };
    const stored = createHarness({ memory: { type: 'EXISTING', arn: MEMORY_ARN } });
    const { values: reapplied, replaced } = afterRefusal(opened, values, stored);
    expect(replaced).toEqual([
      { label: 'Memory', text: 'Existing Memory resource' },
      { label: 'Memory resource', text: 'notes-abcdefghij' },
    ]);
    expect(harnessChanges(stored, reapplied)).toEqual({
      memory: { type: 'DISABLED' },
      loaded: { memory: stored.memory },
    });
  });
});
