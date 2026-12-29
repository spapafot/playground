import {
  alignment,
  background,
  buttonStyle,
  inputStyle,
  type PreviewValues,
  verticalAlignment,
} from './preview-styles';
import { FormBox, OptionControl, PageBar } from './preview-parts';

const REGULAR_GAP_PX = 20;
const COMPACT_GAP_PX = 12;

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
    <FormBox values={values} gap={gap}>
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
    </FormBox>
  );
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
        <PageBar values={values} name="header" />
      )}
      <div
        style={{
          display: 'flex',
          flex: 1,
          alignItems: verticalAlignment(values.choice('categories.form.location.vertical')),
          justifyContent: alignment(values.choice('categories.form.location.horizontal')),
          padding: '24px 24px 88px',
        }}
      >
        <SignInForm values={values} gap={gap} />
      </div>
      {values.isOn('categories.global.pageFooter.enabled') && (
        <PageBar values={values} name="footer" />
      )}
    </div>
  );
}
