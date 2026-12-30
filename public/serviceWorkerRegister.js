// The worker only keeps pictures for the chat. It takes over quietly: reloading
// for it loaded every first visit twice and cancelled an early tap on a link.
if ("serviceWorker" in navigator) {
  const ready = () => {
    // Until it controls the page, uploads use the fallback in utils/chat.ts.
    window._SW_ENABLED = Boolean(navigator.serviceWorker.controller);
  };
  navigator.serviceWorker.addEventListener("controllerchange", ready);
  navigator.serviceWorker.register("/serviceWorker.js").then(ready, (err) => {
    console.error("ServiceWorker registration failed: ", err);
  });
}
