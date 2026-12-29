import type { WafJson } from '../waf-types';

export function isGroup(value: unknown): value is WafJson {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A member that is a group; an empty one when it is missing. */
export function groupIn(parent: WafJson, name: string): WafJson {
  const value = parent[name];
  return isGroup(value) ? value : {};
}

export function textIn(parent: WafJson, name: string): string {
  const value = parent[name];
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

export function textsIn(parent: WafJson, name: string): string[] {
  const value = parent[name];
  return Array.isArray(value) ? value.map(String) : [];
}

export function groupsIn(parent: WafJson, name: string): WafJson[] {
  const value = parent[name];
  return Array.isArray(value) ? value.filter(isGroup) : [];
}

/** The only member of a group, such as the type of a statement with its content. */
export function onlyMember(group: WafJson): [name: string, content: WafJson] | null {
  const [member, ...others] = Object.entries(group);
  if (!member || others.length > 0 || !isGroup(member[1])) return null;
  return [member[0], member[1]];
}
