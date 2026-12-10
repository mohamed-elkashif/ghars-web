// Where the API lives. The app is served from Cloudflare Pages and the API from Render, so an absolute
// origin is needed there; when the same build is served by the API itself (Render, or a local dev server)
// the relative path keeps it same-origin and CORS never comes into play.
(function () {
  var host = window.location.hostname;
  var sameHost = host === 'localhost' || host === '127.0.0.1' || host.indexOf('onrender.com') !== -1;
  window.__GHARS_API_BASE__ = sameHost ? '' : 'https://ghars-api.onrender.com';
})();
