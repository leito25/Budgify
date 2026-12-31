/** What the Android Back button does: close what is open, go back a page, then leave. */

type Close = () => void;

const open: Close[] = [];
let pages: string[] = [];
let pagesOwner = "";

/** Registers an open dialog or menu. Returns the function that unregisters it. */
export function registerCloser(close: Close): () => void {
  open.push(close);
  return () => {
    const index = open.lastIndexOf(close);
    if (index >= 0) open.splice(index, 1);
  };
}

/**
 * Remembers the page shown. A new owner (another sign-in or workspace) starts
 * over, so Back never returns to an earlier owner's page.
 */
export function visitPage(page: string, owner: string): void {
  if (owner !== pagesOwner) {
    pagesOwner = owner;
    pages = [];
  }
  if (pages.at(-1) !== page) pages.push(page);
}

export function goBack({
  showPage,
  leave,
}: {
  showPage: (page: string) => void;
  leave: () => void;
}): void {
  const close = open.at(-1);
  if (close) return close();
  if (pages.length < 2) return leave();
  pages.pop();
  showPage(pages[pages.length - 1]);
}
