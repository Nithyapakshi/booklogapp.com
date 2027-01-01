// The browser offers its install prompt once per page load, often before the library has loaded and the install bar
// exists. This small script runs first and keeps the offer, so the bar can pick it up whenever it appears.
export const INSTALL_READY = "booklog:install-ready"
export const CAPTURE_INSTALL_PROMPT = `window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__booklogInstall=e;window.dispatchEvent(new Event("${INSTALL_READY}"))});window.addEventListener("appinstalled",function(){window.__booklogInstall=null})`
