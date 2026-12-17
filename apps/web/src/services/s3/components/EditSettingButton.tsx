import Button from '@cloudscape-design/components/button';
import { useNavigate } from 'react-router-dom';

import { s3Paths, type BucketSettingId } from '../s3-paths';

interface EditSettingButtonProps {
  bucketName: string;
  settingId: BucketSettingId;
  /** Tells the tab's "Edit" buttons apart for screen readers. */
  settingName: string;
  /** Set while the bucket's other settings rule the edit out. */
  disabledReason?: string;
}

/** The "Edit" button in a setting's container header. */
export function EditSettingButton({
  bucketName,
  settingId,
  settingName,
  disabledReason,
}: EditSettingButtonProps) {
  const navigate = useNavigate();
  return (
    <Button
      ariaLabel={`Edit ${settingName}`}
      disabled={disabledReason !== undefined}
      disabledReason={disabledReason}
      onClick={() => navigate(s3Paths.editSetting(bucketName, settingId))}
    >
      Edit
    </Button>
  );
}
