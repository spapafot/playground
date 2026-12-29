import ExpandableSection from '@cloudscape-design/components/expandable-section';

/** Not in the console: what a definition can hold although the emulator does not run it. */
export function EmulatorLimits() {
  return (
    <ExpandableSection headerText="What the emulator does not run">
      <ul>
        <li>
          Variables that a state sets with <code>Assign</code> are lost after a Wait state.
        </li>
        <li>
          A task that waits for a task token fails inside a Map state. Outside of one it works.
        </li>
        <li>
          Some <code>aws-sdk</code> integrations fail with the error <code>States.Runtime</code>,
          for example <code>lambda:listFunctions</code> and every call to AWS KMS or API Gateway.
          The cause of the error says so.
        </li>
        <li>
          The check above does not find an integration or a resource that does not exist. The
          execution fails at that step.
        </li>
      </ul>
    </ExpandableSection>
  );
}
