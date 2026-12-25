import type { CSSProperties, ReactNode } from 'react';

import {
  alignment,
  background,
  buttonStyle,
  inputStyle,
  type PreviewValues,
} from './preview-styles';

const REGULAR_GAP_PX = 20;
const COMPACT_GAP_PX = 12;
const LOGO_STYLE: CSSProperties = { maxHeight: 48, maxWidth: '60%' };

/** The place of a logo that Cognito provides, whose image is not part of the style. */
function LogoPlaceholder({ color }: { color: string | undefined }) {
  return (
    <span style={{ border: '1px dashed', borderColor: color, color, padding: '6px 16px' }}>
      Logo
    </span>
  );
}

function Logo({ image, color }: { image: string | null; color: string | undefined }) {
  return image ? <img src={image} alt="" style={LOGO_STYLE} /> : <LogoPlaceholder color={color} />;
}

function PageBar({
  values,
  path,
  images,
  border,
}: {
  values: PreviewValues;
  path: 'components.pageHeader' | 'components.pageFooter';
  images: { logo: string; background: string };
  border: 'borderTop' | 'borderBottom';
}) {
  const textColor = values.color('components.pageText.$mode.bodyColor');
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: alignment(values.choice(`${path}.logo.location`)),
        minHeight: 48,
        padding: '8px 20px',
        alignItems: 'center',
        [border]: `1px solid ${values.color(`${path}.$mode.borderColor`) ?? 'transparent'}`,
        ...background(
          values.color(`${path}.$mode.background.color`),
          values.image(images.background),
          values.isOn(`${path}.backgroundImage.enabled`),
        ),
      }}
    >
      {values.isOn(`${path}.logo.enabled`) && (
        <Logo image={values.image(images.logo)} color={textColor} />
      )}
    </div>
  );
}

function Divider({ values, children }: { values: PreviewValues; children: ReactNode }) {
  const line = (
    <span
      style={{
        flex: 1,
        borderTop: `1px solid ${values.color('componentClasses.divider.$mode.borderColor') ?? 'transparent'}`,
      }}
    />
  );
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      {line}
      {children}
      {line}
    </div>
  );
}

function SignInForm({ values }: { values: PreviewValues }) {
  const gap =
    values.choice('categories.global.spacingDensity') === 'COMPACT'
      ? COMPACT_GAP_PX
      : REGULAR_GAP_PX;
  const headingColor = values.color('components.pageText.$mode.headingColor');
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap,
        width: 320,
        padding: gap + REGULAR_GAP_PX / 2,
        borderStyle: 'solid',
        borderWidth: values.size('components.form.borderWidth'),
        borderColor: values.color('components.form.$mode.borderColor'),
        borderRadius: values.size('components.form.borderRadius'),
        ...background(
          values.color('components.form.$mode.backgroundColor'),
          values.image('FORM_BACKGROUND'),
          values.isOn('components.form.backgroundImage.enabled'),
        ),
      }}
    >
      {values.isOn('components.form.logo.enabled') && (
        <div
          style={{
            display: 'flex',
            justifyContent: alignment(values.choice('components.form.logo.location')),
          }}
        >
          <Logo image={values.image('FORM_LOGO')} color={headingColor} />
        </div>
      )}
      <div>
        <div style={{ fontSize: 24, lineHeight: '32px', fontWeight: 700, color: headingColor }}>
          Sign in
        </div>
        <div style={{ color: values.color('components.pageText.$mode.descriptionColor') }}>
          Sign in to your account.
        </div>
      </div>
      <div style={buttonStyle(values, 'components.idpButton.standard')}>
        Continue with your provider
      </div>
      <Divider values={values}>
        <span style={{ color: values.color('components.pageText.$mode.bodyColor') }}>or</span>
      </Divider>
      <div>
        <div
          style={{
            fontWeight: 700,
            color: values.color('componentClasses.inputLabel.$mode.textColor'),
          }}
        >
          Email address
        </div>
        <div style={{ ...inputStyle(values), marginTop: 4 }}>name@host.com</div>
      </div>
      <div style={buttonStyle(values, 'components.primaryButton')}>Next</div>
      <div style={{ color: values.color('components.pageText.$mode.bodyColor') }}>
        New user?{' '}
        <span style={{ color: values.color('componentClasses.link.$mode.defaults.textColor') }}>
          Create an account
        </span>
      </div>
    </div>
  );
}

/** A picture of the sign-in page with the settings of the style. */
export function SignInPreview({ values }: { values: PreviewValues }) {
  return (
    <div
      role="img"
      aria-label="Preview of the sign-in page"
      style={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: 560,
        ...background(
          values.color('components.pageBackground.$mode.color'),
          values.image('PAGE_BACKGROUND'),
          values.isOn('components.pageBackground.image.enabled'),
        ),
      }}
    >
      {values.isOn('categories.global.pageHeader.enabled') && (
        <PageBar
          values={values}
          path="components.pageHeader"
          images={{ logo: 'PAGE_HEADER_LOGO', background: 'PAGE_HEADER_BACKGROUND' }}
          border="borderBottom"
        />
      )}
      <div
        style={{
          display: 'flex',
          flex: 1,
          alignItems: 'center',
          justifyContent: alignment(values.choice('categories.form.location.horizontal')),
          padding: 24,
        }}
      >
        <SignInForm values={values} />
      </div>
      {values.isOn('categories.global.pageFooter.enabled') && (
        <PageBar
          values={values}
          path="components.pageFooter"
          images={{ logo: 'PAGE_FOOTER_LOGO', background: 'PAGE_FOOTER_BACKGROUND' }}
          border="borderTop"
        />
      )}
    </div>
  );
}
