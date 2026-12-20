/** The tabs of a stage on the Stages page, kept in ?tab= so form pages can return to theirs. */
export const STAGE_TABS = {
  logs: 'logs',
  variables: 'variables',
  deployments: 'deployments',
  canary: 'canary',
} as const;
