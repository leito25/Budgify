import { App } from "@capacitor/app";
import { useEffect } from "react";
import { goBack, visitPage } from "./back";
import { isAndroidApp } from "./platform";

/** `replace`, so the page left behind is not added to the web view's history. */
const showPage = (page: string) => window.location.replace(`#${page}`);
const leave = () => void App.exitApp();

/** Wires Android's Back button. `page` is null while the app is about to redirect. */
export function useBackButton(page: string | null, owner: string): void {
  useEffect(() => {
    if (page) visitPage(page, owner);
  }, [page, owner]);

  useEffect(() => {
    if (!isAndroidApp()) return;
    const listening = App.addListener("backButton", () =>
      goBack({ showPage, leave }),
    );
    return () => void listening.then((handle) => handle.remove());
  }, []);
}
