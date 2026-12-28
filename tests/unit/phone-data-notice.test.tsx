// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhoneDataNotice } from "../../shared/components/PhoneDataNotice";
import { translate } from "../../shared/i18n";
import { platformKey } from "../../shared/native/wording";
import { ThisPhoneSection } from "../../src/settings/ThisPhoneSection";

const platform = vi.hoisted(() => ({ android: true }));
vi.mock("../../shared/native/platform.ts", () => ({
  isAndroidApp: () => platform.android,
}));

const t = (key: Parameters<typeof translate>[1]) =>
  translate("en", platformKey(key));
const notice = () => screen.queryByText(/entered on the web do not appear/);

beforeEach(() => {
  platform.android = true;
  localStorage.clear();
});
afterEach(cleanup);

describe("the phone's own data", () => {
  it("is not mentioned on the web", () => {
    platform.android = false;
    render(
      <>
        <PhoneDataNotice closable t={t} />
        <ThisPhoneSection t={t} />
      </>,
    );

    expect(notice()).toBeNull();
    expect(t("signin.privacy")).toContain("this browser");
    expect(t("storage.localstorage")).toContain("browser");
  });

  it("stays closed once closed, but not on the other screens", () => {
    const first = render(<PhoneDataNotice closable t={t} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(notice()).toBeNull();
    first.unmount();

    render(<PhoneDataNotice closable t={t} />);
    expect(notice()).toBeNull();

    render(<PhoneDataNotice t={t} />);
    expect(notice()).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("is on the Settings page", () => {
    render(<ThisPhoneSection t={t} />);

    expect(screen.getByRole("heading", { name: "This phone" })).toBeTruthy();
    expect(notice()).toBeTruthy();
  });

  it("says this phone rather than this browser", () => {
    expect(t("signin.privacy")).toContain("this phone");
    expect(t("signin.privacy")).not.toContain("browser");
    expect(t("storage.localstorage")).not.toContain("browser");
  });
});
