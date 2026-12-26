/**
 * Run from <head>: marks the page as inside the phone app (its user agent, set
 * in capacitor.config.ts) before anything paints.
 */
export const APP_MARK_SCRIPT = `if(navigator.userAgent.indexOf("VolSocApp")!==-1)document.documentElement.setAttribute("data-app","")`;
