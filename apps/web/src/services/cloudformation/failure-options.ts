/** The two answers to a failure as radio buttons, which the console words the same everywhere. */
export const ROLL_BACK = 'roll-back';
export const PRESERVE = 'preserve';
export const USE_POLICY = 'use-policy';
export const DELETE_ALL = 'delete-all';

export const ROLL_BACK_DESCRIPTION = 'Roll back the stack to the last known stable state.';
export const PRESERVE_DESCRIPTION =
  'Preserves the state of successfully provisioned resources, while rolling back failed resources to the last known stable state. Resources without a last known stable state will be deleted upon the next stack operation.';

export const DELETE_NEW_RESOURCES_LABEL = 'Delete newly created resources during a rollback';
export const DELETE_NEW_RESOURCES_DESCRIPTION =
  'Specify whether resources that were created during a failed operation should be deleted regardless of their deletion policy.';
export const DELETE_NEW_RESOURCES_ITEMS = [
  {
    value: USE_POLICY,
    label: 'Use deletion policy',
    description:
      'Retains or deletes created resources according to their attached deletion policy.',
  },
  {
    value: DELETE_ALL,
    label: 'Delete all newly created resources',
    description:
      'Deletes created resources during a rollback regardless of their attached deletion policy.',
  },
];
