import { vi } from "vitest";
import type { DeviceCopy } from "../../shared/api/use-device-copy";

export function deviceCopy(changes: Partial<DeviceCopy> = {}): DeviceCopy {
  return {
    counts: { loans: 2, income: 1 },
    conversion: null,
    available: true,
    offered: true,
    copying: false,
    failure: null,
    copy: vi.fn(),
    close: vi.fn(),
    ...changes,
  };
}
