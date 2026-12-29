import Link from '@cloudscape-design/components/link';

const HIERARCHIES_URL =
  'https://docs.aws.amazon.com/systems-manager/latest/userguide/sysman-paramstore-hierarchies.html';

/** The hint under the name on both forms. */
export function HierarchyHint() {
  return (
    <>
      When naming a parameter, you can use forward slashes (/) to organize it into a hierarchy.{' '}
      <Link external fontSize="inherit" variant="primary" href={HIERARCHIES_URL}>
        Learn more about hierarchies
      </Link>
    </>
  );
}
