import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { CidrBlockField } from './CidrBlockField';

function Harness({ initial, within }: { initial: string; within?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <CidrBlockField
      label="IPv4 CIDR block"
      ariaLabel="IPv4 CIDR block"
      value={value}
      onChange={setValue}
      within={within}
    />
  );
}

function input(): HTMLInputElement {
  return screen.getByRole('textbox', { name: 'IPv4 CIDR block' }) as HTMLInputElement;
}

describe('CidrBlockField', () => {
  it('should not submit an enclosing form when a stepper is clicked', () => {
    // Arrange
    const submitted: string[] = [];
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submitted.push('submit');
        }}
      >
        <Harness initial="10.0.0.0/16" />
      </form>,
    );

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Next address' }));

    // Assert
    expect(input().value).toBe('10.1.0.0/16');
    expect(submitted).toEqual([]);
  });

  it('should show the IP count and disable "Next CIDR mask" at /16', () => {
    // Arrange
    render(<Harness initial="10.0.0.0/16" />);

    // Assert
    expect(screen.getByText('65,536 IPs')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next CIDR mask' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous CIDR mask' })).toBeEnabled();
  });

  it('should step the address and the mask', () => {
    // Arrange
    render(<Harness initial="10.0.0.0/16" />);

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Next address' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous CIDR mask' }));

    // Assert
    expect(input().value).toBe('10.1.0.0/17');
    expect(screen.getByText('32,768 IPs')).toBeInTheDocument();
  });

  it('should disable every stepper while the value is not a block', () => {
    // Arrange
    render(<Harness initial="" />);

    // Assert
    for (const name of [
      'Previous address',
      'Next address',
      'Next CIDR mask',
      'Previous CIDR mask',
    ]) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
  });

  it('should keep a subnet block inside its VPC', () => {
    // Arrange
    render(<Harness initial="172.31.240.0/20" within="172.31.0.0/16" />);

    // Assert
    expect(screen.getByRole('button', { name: 'Next address' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous address' })).toBeEnabled();
  });
});
