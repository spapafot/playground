import './shell.css';

export const FOOTER_ELEMENT_ID = 'playground-footer';

export function Footer() {
  return (
    <footer id={FOOTER_ELEMENT_ID} className="playground-footer">
      Playground is an independent community project and is not affiliated with or endorsed by AWS.
    </footer>
  );
}
