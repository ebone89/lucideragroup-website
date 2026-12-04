// Without base_url Decap sends sign-in to api.netlify.com; the Worker serves api/auth on this origin.
// A manual config makes Decap ignore config.yml unless it is served with a YAML content type.
window.CMS_MANUAL_INIT = true;
window.addEventListener("DOMContentLoaded", () => {
  window.CMS.init({ config: { backend: { base_url: window.location.origin } } });
});
