import type { CSSProperties } from 'react';

import {
  alignment,
  background,
  buttonStyle,
  inputStyle,
  type PreviewValues,
} from './preview-styles';
import { OptionControl } from './preview-parts';

const REGULAR_GAP_PX = 20;
const COMPACT_GAP_PX = 12;
const FORM_PADDING_PX = 4;
const FORM_WIDTH_PX = 400;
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

/** The logo of the form, inside of it or above it. */
function FormLogo({ values }: { values: PreviewValues }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: alignment(values.choice('components.form.logo.location')),
      }}
    >
      <Logo
        image={values.image('FORM_LOGO')}
        color={values.color('components.pageText.$mode.headingColor')}
      />
    </div>
  );
}

function Field({
  values,
  label,
  placeholder,
}: {
  values: PreviewValues;
  label: string;
  placeholder: string;
}) {
  const labelColor = values.color('componentClasses.inputLabel.$mode.textColor');
  return (
    <div>
      <div style={{ fontWeight: 700, color: labelColor }}>{label}</div>
      <div style={{ ...inputStyle(values), marginTop: 4, fontStyle: 'italic' }}>{placeholder}</div>
    </div>
  );
}

function SignInForm({ values, gap }: { values: PreviewValues; gap: number }) {
  const bodyColor = values.color('components.pageText.$mode.bodyColor');
  const linkColor = values.color('componentClasses.link.$mode.defaults.textColor');
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap,
        boxSizing: 'border-box',
        padding: gap + FORM_PADDING_PX,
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
      {isLogoShown(values) && !isLogoOutside(values) && <FormLogo values={values} />}
      <div>
        <div
          style={{
            fontSize: 24,
            lineHeight: '36px',
            fontWeight: 700,
            color: values.color('components.pageText.$mode.headingColor'),
          }}
        >
          Sign in
        </div>
        <div style={{ color: values.color('components.pageText.$mode.descriptionColor') }}>
          Sign in to your account.
        </div>
      </div>
      <Field values={values} label="Email address" placeholder="name@host.com" />
      <div>
        <Field values={values} label="Password" placeholder="Enter password" />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
          <OptionControl values={values} isSelected={false} />
          <span style={{ flex: 1, color: bodyColor }}>Show password</span>
          <span style={{ color: linkColor }}>Forgot your password?</span>
        </div>
      </div>
      <div style={buttonStyle(values, 'components.primaryButton')}>Sign in</div>
      <div style={{ color: bodyColor, textAlign: 'center' }}>
        New user? <span style={{ color: linkColor }}>Create an account</span>
      </div>
    </div>
  );
}

function isLogoShown(values: PreviewValues): boolean {
  return values.isOn('components.form.logo.enabled');
}

function isLogoOutside(values: PreviewValues): boolean {
  return values.choice('components.form.logo.formInclusion') === 'OUT';
}

/** A picture of the sign-in page with the settings of the style. */
export function SignInPreview({ values }: { values: PreviewValues }) {
  const isCompact = values.choice('categories.global.spacingDensity') === 'COMPACT';
  const gap = isCompact ? COMPACT_GAP_PX : REGULAR_GAP_PX;
  return (
    <div
      role="img"
      aria-label="Preview of the sign-in page"
      style={{
        display: 'flex',
        flexDirection: 'column',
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
          padding: '24px 24px 88px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap,
            width: FORM_WIDTH_PX,
            maxWidth: '100%',
          }}
        >
          {isLogoShown(values) && isLogoOutside(values) && <FormLogo values={values} />}
          <SignInForm values={values} gap={gap} />
        </div>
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
