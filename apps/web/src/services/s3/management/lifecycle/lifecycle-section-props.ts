import type { LifecycleDraft, LifecycleErrors } from './lifecycle-draft';

/** Every container of the lifecycle rule form edits a part of the same draft. */
export interface LifecycleSectionProps {
  draft: LifecycleDraft;
  onChange: (change: Partial<LifecycleDraft>) => void;
  /** Undefined until the form was submitted once. */
  errors: LifecycleErrors | undefined;
}
