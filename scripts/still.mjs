/** Keeps a page as it was opened, so that editing the code doesn't reload it in the middle of a check. */
export const still = (page) => page.evaluateOnNewDocument(() => {
  const Real = window.WebSocket
  window.WebSocket = function (url, kind) { return String(kind).startsWith('vite') ? Object.assign(new EventTarget(), { readyState: 0, send() {}, close() {} }) : new Real(url, kind) }
})
