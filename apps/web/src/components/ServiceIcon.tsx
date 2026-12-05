import { serviceIconUrl, type ServiceIconRef } from './service-icons';
import './service-icon.css';

const DEFAULT_SIZE = 24;

/**
 * A service icon, served from public/service-icons. The empty alt keeps it decorative, so the
 * link or label next to it names the service.
 */
export function ServiceIcon({
  icon,
  size = DEFAULT_SIZE,
}: {
  icon: ServiceIconRef;
  size?: number;
}) {
  return (
    <img
      src={serviceIconUrl(icon)}
      alt=""
      width={size}
      height={size}
      className="playground-service-icon"
    />
  );
}
