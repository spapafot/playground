import { RouterLink } from '../../../components/RouterLink';
import type { TaskResource } from './task-resource';

/** What a task called, with a link when Playground has a page for it. */
export function ResourceLink({ resource }: { resource: TaskResource }) {
  return resource.href === null ? (
    resource.label
  ) : (
    <RouterLink href={resource.href}>{resource.label}</RouterLink>
  );
}
