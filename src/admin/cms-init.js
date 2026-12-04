// Decap reads config.yml itself only when the server sends a YAML content type; fetching it here does not depend on that.
window.CMS_MANUAL_INIT = true;
window.addEventListener("DOMContentLoaded", () => {
  fetch("config.yml", { cache: "no-cache" })
    .then((res) => {
      if (!res.ok) throw new Error(`config.yml ${res.status}`);
      return res.json();
    })
    .then((config) => {
      // Without base_url Decap sends sign-in to api.netlify.com; the Worker serves api/auth on this origin.
      if (config.backend.name === "github" && !config.backend.base_url) {
        config.backend.base_url = window.location.origin;
      }
      window.CMS.init({ config: { ...config, load_config_file: false } });
    })
    .catch((err) => {
      console.error(err);
      const note = document.createElement("p");
      note.style.cssText = "font: 16px/1.5 sans-serif; margin: 40px auto; max-width: 560px; padding: 0 16px";
      note.textContent = "The editor could not load. Check your connection and reload the page.";
      document.body.append(note);
    });
});
