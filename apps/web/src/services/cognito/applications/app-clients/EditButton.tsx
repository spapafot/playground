import Button from '@cloudscape-design/components/button';
import { useNavigate } from 'react-router-dom';

export function EditButton({ href, label }: { href: string; label: string }) {
  const navigate = useNavigate();
  return (
    <Button ariaLabel={label} onClick={() => navigate(href)}>
      Edit
    </Button>
  );
}
