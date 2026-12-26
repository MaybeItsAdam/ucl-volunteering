/**
 * Run from <head>: marks the page as inside the phone app (its user agent, set
 * in capacitor.config.ts) before anything paints. data-scroll-behavior is
 * Next's switch: a new screen opens at its top at once, where the site's smooth
 * scrolling would have it glide there while the screen slides in.
 */
export const APP_MARK_SCRIPT = `if(navigator.userAgent.indexOf("VolSocApp")!==-1){var d=document.documentElement;d.setAttribute("data-app","");d.setAttribute("data-scroll-behavior","smooth")}`;
