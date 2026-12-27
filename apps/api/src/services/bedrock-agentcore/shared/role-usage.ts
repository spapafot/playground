import type { AgentCoreContext } from '../agentcore-context.js';
import { getHarness, type HarnessDto, listHarnesses } from '../harness/harnesses-service.js';
import { type BrowserDto, getBrowser, listBrowsers } from '../tools/browsers-service.js';

function isRoleNamed(roleArn: string | null, roleName: string): boolean {
  return roleArn?.split('/').at(-1) === roleName;
}

export async function findBrowsersWithRole(
  context: AgentCoreContext,
  roleName: string,
): Promise<BrowserDto[]> {
  const own = (await listBrowsers(context)).filter(({ builtIn }) => !builtIn);
  const browsers = await Promise.all(own.map(({ id }) => getBrowser(context, id)));
  return browsers.filter(({ executionRoleArn }) => isRoleNamed(executionRoleArn, roleName));
}

export async function findHarnessesWithRole(
  context: AgentCoreContext,
  roleName: string,
): Promise<HarnessDto[]> {
  const summaries = await listHarnesses(context);
  const harnesses = await Promise.all(summaries.map(({ id }) => getHarness(context, id)));
  return harnesses.filter(({ roleArn }) => isRoleNamed(roleArn, roleName));
}

/**
 * Whether a browser or a harness has the role. Agents, gateways, memories, evaluation
 * configurations, capacity providers, A/B tests and consent portals are not asked: their lists do
 * not name the role either, so each refused save would read every one of them.
 */
export async function isRoleInUse(context: AgentCoreContext, roleName: string): Promise<boolean> {
  const users = await Promise.all([
    findBrowsersWithRole(context, roleName),
    findHarnessesWithRole(context, roleName),
  ]);
  return users.flat().length > 0;
}
