/**
 * Keeps `node_modules` out of the installer: Vite has bundled what the page
 * needs, and the main process uses only Electron and Node.
 */
export default function beforeBuild() {
  return false;
}
