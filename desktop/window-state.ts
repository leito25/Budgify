export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What is saved on closing: the size when not maximized, and whether it was. */
export interface WindowState extends Bounds {
  maximized: boolean;
}

export interface Placement {
  bounds: Bounds;
  maximized: boolean;
}

export const MINIMUM_SIZE = { width: 375, height: 600 };
const FIRST_SIZE = { width: 1280, height: 800 };
/** How much of the title bar must be on a screen for the window to be moved. */
const GRIP = { width: 100, height: 16, titleBar: 32 };
/** Windows reports a snapped window a few pixels larger than the screen. */
const FRAME_SLACK = 16;

export function parseWindowState(text: string): WindowState | null {
  let value: Partial<WindowState> | null;
  try {
    value = JSON.parse(text) as Partial<WindowState> | null;
  } catch {
    return null;
  }
  const { x, y, width, height, maximized } = value ?? {};
  const numbers = [x, y, width, height];
  if (!numbers.every(Number.isFinite) || typeof maximized !== "boolean")
    return null;
  return { x, y, width, height, maximized } as WindowState;
}

function overlap(
  start: number,
  size: number,
  otherStart: number,
  otherSize: number,
): number {
  return (
    Math.min(start + size, otherStart + otherSize) - Math.max(start, otherStart)
  );
}

function canBeGrabbed(window: Bounds, screen: Bounds): boolean {
  return (
    overlap(window.x, window.width, screen.x, screen.width) >= GRIP.width &&
    overlap(window.y, GRIP.titleBar, screen.y, screen.height) >= GRIP.height
  );
}

function sharedArea(window: Bounds, screen: Bounds): number {
  const width = overlap(window.x, window.width, screen.x, screen.width);
  const height = overlap(window.y, window.height, screen.y, screen.height);
  return Math.max(0, width) * Math.max(0, height);
}

/** Of the screens the window can be moved on, the one holding most of it. */
function screenOf(window: Bounds, screens: Bounds[]): Bounds | undefined {
  return screens
    .filter((screen) => canBeGrabbed(window, screen))
    .sort((a, b) => sharedArea(window, b) - sharedArea(window, a))[0];
}

/** Never below the minimum, even on a screen smaller than that. */
function fit(length: number, available: number, minimum: number): number {
  const limited = length > available + FRAME_SLACK ? available : length;
  return Math.max(limited, minimum);
}

function fitSize(
  size: { width: number; height: number },
  screen: Bounds,
): { width: number; height: number } {
  return {
    width: fit(size.width, screen.width, MINIMUM_SIZE.width),
    height: fit(size.height, screen.height, MINIMUM_SIZE.height),
  };
}

function centered(
  size: { width: number; height: number },
  screen: Bounds,
): Bounds {
  const { width, height } = fitSize(size, screen);
  return {
    x: screen.x + Math.max(0, Math.round((screen.width - width) / 2)),
    y: screen.y + Math.max(0, Math.round((screen.height - height) / 2)),
    width,
    height,
  };
}

/** Where a window goes along one side: unmoved unless it had to shrink. */
function position(
  start: number,
  length: number,
  fitted: number,
  screenStart: number,
  screenLength: number,
): number {
  if (fitted >= length) return start;
  const last = screenStart + Math.max(0, screenLength - fitted);
  return Math.min(Math.max(start, screenStart), last);
}

/** `screens` and `main` are the work areas of the connected displays. */
export function placeWindow(
  saved: WindowState | null,
  screens: Bounds[],
  main: Bounds,
): Placement {
  if (!saved) return { bounds: centered(FIRST_SIZE, main), maximized: false };
  const screen = screenOf(saved, screens);
  const { maximized } = saved;
  if (!screen) return { bounds: centered(saved, main), maximized };
  const { width, height } = fitSize(saved, screen);
  const x = position(saved.x, saved.width, width, screen.x, screen.width);
  const y = position(saved.y, saved.height, height, screen.y, screen.height);
  return { bounds: { x, y, width, height }, maximized };
}
