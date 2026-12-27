import type { ToolSession } from './tool-sessions-types';

/** A session that ended stays in the list, but takes no more calls. */
export function isRunning({ status }: ToolSession): boolean {
  return status === 'READY';
}
