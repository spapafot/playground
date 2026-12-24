import { useEffect, useState } from 'react';

function useIsPointerPressed(): boolean {
  const [isPressed, setIsPressed] = useState(false);
  useEffect(() => {
    let release: number | undefined;
    const onDown = () => {
      window.clearTimeout(release);
      setIsPressed(true);
    };
    // The click comes after the pointer is up, in the same task
    const onUp = () => {
      window.clearTimeout(release);
      release = window.setTimeout(() => setIsPressed(false));
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    return () => {
      window.clearTimeout(release);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
    };
  }, []);
  return isPressed;
}

/**
 * The value to draw, which stays the same while a mouse button is down. A field that commits its
 * text when it loses the focus can grow the page between the press and the release: the button
 * under the pointer moves away and the click is lost.
 */
export function useHeldWhilePressed<Value>(value: Value): Value {
  const isPressed = useIsPointerPressed();
  const [held, setHeld] = useState(value);
  if (!isPressed && held !== value) setHeld(value);
  return isPressed ? held : value;
}
