import ButtonDropdown from '@cloudscape-design/components/button-dropdown';

interface CreatePolicyMenuProps {
  onCreate: () => void;
  onCreateSample: () => void;
  isCreatingSample: boolean;
}

/** The console's "Create policy" split button. */
export function CreatePolicyMenu({
  onCreate,
  onCreateSample,
  isCreatingSample,
}: CreatePolicyMenuProps) {
  return (
    <ButtonDropdown
      variant="primary"
      ariaLabel="More ways to create a policy"
      mainAction={{ text: 'Create policy', onClick: onCreate }}
      loading={isCreatingSample}
      items={[{ id: 'sample', text: 'Create sample policy' }]}
      onItemClick={onCreateSample}
    />
  );
}
