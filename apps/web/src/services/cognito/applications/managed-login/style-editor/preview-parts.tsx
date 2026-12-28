import type { PreviewValues } from './preview-styles';

/** A checkbox, as the sign-in page and the option controls show it. */
export function OptionControl({
  values,
  isSelected,
}: {
  values: PreviewValues;
  isSelected: boolean;
}) {
  const path = `componentClasses.optionControls.$mode.${isSelected ? 'selected' : 'defaults'}`;
  const backgroundColor = values.color(`${path}.backgroundColor`);
  return (
    <span
      style={{
        display: 'inline-flex',
        flex: 'none',
        alignItems: 'center',
        justifyContent: 'center',
        boxSizing: 'border-box',
        width: 16,
        height: 16,
        fontSize: 12,
        borderRadius: 3,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: values.color(`${path}.borderColor`) ?? backgroundColor,
        backgroundColor,
        color: values.color(`${path}.foregroundColor`),
      }}
    >
      {isSelected ? '✓' : ''}
    </span>
  );
}
