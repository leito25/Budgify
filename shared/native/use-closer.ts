import { useEffect, useRef } from "react";
import { registerCloser } from "./back";

/** Lets Android's Back button close this while it is open. */
export function useCloser(isOpen: boolean, close: () => void): void {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!isOpen) return;
    return registerCloser(() => latest.current());
  }, [isOpen]);
}
