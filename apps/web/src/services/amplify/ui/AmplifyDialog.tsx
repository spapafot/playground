import { Button, Divider, Heading } from '@aws-amplify/ui-react';
import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type ReactNode,
  type SyntheticEvent,
} from 'react';

import { Icon } from './Icon';

const DEFAULT_MAX_WIDTH_PX = 700;
/** Keeps a margin around the dialog on narrow windows. */
const VIEWPORT_MARGIN = '2rem';
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface AmplifyDialogProps {
  open: boolean;
  /** Called by Escape and the close button; the page sets open to false. */
  onClose: () => void;
  heading: ReactNode;
  children: ReactNode;
  /** The buttons, right-aligned under a divider ("Cancel", then the primary action). */
  footer?: ReactNode;
  /** The dialog fits its content up to this width, as the console's (700 px by default). */
  maxWidth?: number;
  /**
   * A set width instead, for a dialog whose console content is wider than Playground's: the
   * console's Delete app alert (590 px) or its S3 picker table (700 px).
   */
  width?: number;
  /** Accessible name when the heading is not plain text. Defaults to the heading. */
  ariaLabel?: string;
}

/**
 * The console's modal dialog: a native <dialog> opened with showModal(), so the browser traps
 * focus and dims the page. It renders only while open; closing returns focus to the opener.
 * Focus starts on the element marked data-autofocus, else on the first focusable one (React's
 * autoFocus cannot work here: the dialog is not open yet when React focuses the element).
 */
export function AmplifyDialog(props: AmplifyDialogProps) {
  if (!props.open) {
    return null;
  }
  return <OpenDialog {...props} />;
}

function canShowModal(dialog: HTMLDialogElement): boolean {
  // jsdom and old browsers have no showModal; the dialog then opens as a plain open element.
  return typeof dialog.showModal === 'function';
}

function OpenDialog({
  onClose,
  heading,
  children,
  footer,
  maxWidth = DEFAULT_MAX_WIDTH_PX,
  width,
  ariaLabel,
}: AmplifyDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return undefined;
    }
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (canShowModal(dialog)) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      dialog.setAttribute('open', '');
    }
    const autofocusTarget =
      dialog.querySelector<HTMLElement>('[data-autofocus]') ??
      dialog.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    (autofocusTarget ?? dialog).focus();

    return () => {
      if (canShowModal(dialog) && dialog.open) {
        dialog.close();
      }
      if (opener?.isConnected) {
        opener.focus();
      }
    };
  }, []);

  // The browser fires "cancel" for Escape; the page decides whether the dialog closes.
  function handleCancel(event: SyntheticEvent<HTMLDialogElement>): void {
    event.preventDefault();
    onClose();
  }

  // Without showModal there is no cancel event, so Escape is handled here.
  function handleKeyDown(event: KeyboardEvent<HTMLDialogElement>): void {
    const dialog = dialogRef.current;
    if (event.key === 'Escape' && dialog && !canShowModal(dialog)) {
      event.preventDefault();
      onClose();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="amplify-dialog"
      aria-modal="true"
      aria-labelledby={ariaLabel ? undefined : headingId}
      aria-label={ariaLabel}
      style={{
        width: width === undefined ? 'fit-content' : `${width}px`,
        maxWidth: `min(${width ?? maxWidth}px, calc(100vw - ${VIEWPORT_MARGIN}))`,
      }}
      onCancel={handleCancel}
      onKeyDown={handleKeyDown}
    >
      <div className="playground-amplify-dialog__content">
        <header className="playground-amplify-dialog__header">
          <Heading level={2} fontSize="large" id={headingId}>
            {heading}
          </Heading>
          <Button aria-label="Dismiss dialog" onClick={onClose}>
            <Icon name="x" size={16} />
          </Button>
        </header>
        {children}
        {footer && (
          <footer className="playground-amplify-dialog__footer">
            <Divider />
            <div className="playground-amplify-dialog__actions">{footer}</div>
          </footer>
        )}
      </div>
    </dialog>
  );
}
