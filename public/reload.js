// Deploys put this file at /dist/bundle.js, where the app was until v1.6.3.
// The old site did not say how long to keep its pages, so browsers open their own copy of them for months without asking. Those
// pages all load that file. Here it loads them again, which makes the browser ask for the current page.
{
  const key = `reloaded ${location.pathname}`;
  // not again and again, should the page still be the old one
  if (Date.now() - Number(sessionStorage.getItem(key)) > 10_000) {
    sessionStorage.setItem(key, String(Date.now()));
    location.reload();
  }
}
