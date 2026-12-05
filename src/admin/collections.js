const LINK_HINT = "Markdown. Link with [text](https://example.com), or [text](/page-name/) for a page on this site.";
const SLUG_PATTERN = ["^[a-z0-9]+(-[a-z0-9]+)*$", "Use lowercase letters, digits, and single hyphens."];

const str = (name, label, extra = {}) => ({ name, label, widget: "string", ...extra });
const text = (name, label, extra = {}) => ({ name, label, widget: "text", ...extra });
const md = (name, label, extra = {}) => ({
  name, label, widget: "markdown",
  buttons: ["bold", "italic", "link", "bulleted-list", "numbered-list"],
  editor_components: [],
  hint: LINK_HINT,
  ...extra,
});
const list = (name, label, fields, extra = {}) => ({ name, label, widget: "list", fields, ...extra });
const lines = (name, label, extra = {}) => ({
  name, label, widget: "list", field: { name: "line", label: "Line", widget: "text" }, ...extra,
});
const object = (name, label, fields, extra = {}) => ({ name, label, widget: "object", fields, ...extra });
const date = (name, label, extra = {}) => ({
  name, label, widget: "datetime", format: "YYYY-MM-DD", date_format: "YYYY-MM-DD", time_format: false,
  picker_utc: true, ...extra,
});
const body = (label, extra = {}) => md("body", label, { editor_components: ["image"], ...extra });
const draft = { name: "draft", label: "Draft", widget: "boolean", default: false, required: false,
  hint: "Drafts are saved but never published or listed." };

const meta = [
  str("title", "Browser title", { hint: "Shown in the browser tab and in search results." }),
  text("description", "Search description", { hint: "One or two sentences shown in search results." }),
];
const titleText = [str("title", "Title"), text("text", "Text")];
const readout = (valueName) => list("readout", "Status readout", [str("label", "Label"), str(valueName, "Status")]);
const cta = [str("ctaHeading", "Contact heading"), text("ctaText", "Contact text"), str("ctaButton", "Contact button")];

function media(site) {
  return { media_folder: `/content/${site}/uploads`, public_folder: "/uploads" };
}

function files(name, label, site, entries) {
  return { name, label, ...media(site), delete: false, editor: { preview: false }, files: entries };
}

function file(site, key, label, fields) {
  return { name: key, label, file: `content/${site}/data/${key}.json`, fields };
}

function folder(name, label, site, dir, fields) {
  return {
    name, label, ...media(site),
    folder: `content/${site}/${dir}`,
    create: true,
    extension: "md",
    format: "frontmatter",
    slug: "{{slug}}",
    sortable_fields: ["date", "title"],
    editor: { preview: false },
    fields,
  };
}

const hq = files("hq_pages", "HQ: Pages", "hq", [
  file("hq", "home", "Home", [
    ...meta,
    str("kicker", "Kicker"),
    list("headline", "Headline lines", [str("lead", "Line text"), str("em", "Highlighted words", { required: false })]),
    str("readoutCommand", "Readout command"),
    list("readout", "Status readout", [
      str("label", "Label", { hint: "Dots are part of the label. Keep labels the same length so the statuses line up." }),
      str("status", "Status"),
    ]),
    str("servicesHeading", "Services heading"),
    list("services", "Service cards", [
      { name: "site", label: "Links to", widget: "select", options: ["technologies", "strategies", "newsroom", "media"] },
      str("id", "File label"),
      str("title", "Title"),
      text("text", "Text"),
    ]),
  ]),
  file("hq", "about", "About", [
    ...meta,
    str("kicker", "Kicker"),
    str("heading", "Heading"),
    str("headingEm", "Heading highlighted words"),
    text("intro", "Intro"),
    str("whoHeading", "Who runs it heading"),
    text("whoBefore", "Who runs it text", { hint: "Text before the email address, which the page adds." }),
    str("whoAfter", "Text after the email address"),
    str("servicesHeading", "Services heading"),
    list("services", "Services", [str("id", "File label"), ...titleText]),
  ]),
  file("hq", "mission", "Mission and Standards", [
    ...meta,
    str("kicker", "Kicker"),
    str("heading", "Heading"),
    str("headingEm", "Heading highlighted words"),
    str("missionHeading", "Mission heading"),
    text("mission", "Mission"),
    str("standardsHeading", "Standards heading"),
    lines("standards", "Standards"),
  ]),
]);

const serviceId = str("id", "Link name", {
  hint: "Used in links to this service. Changing it breaks links that already point here.",
  pattern: SLUG_PATTERN,
});

const technologies = [
  files("technologies_pages", "Technologies: Pages", "technologies", [
    file("technologies", "home", "Home", [
      ...meta,
      str("kicker", "Kicker"),
      str("headLead", "Headline start"),
      str("headEm", "Headline highlighted words"),
      text("intro", "Intro"),
      str("readoutCommand", "Readout command"),
      readout("status"),
      str("servicesHeading", "Services heading"),
      str("treeRoot", "Services tree root"),
      str("serveHeading", "Who we serve heading"),
      lines("serve", "Who we serve"),
      ...cta,
    ]),
    file("technologies", "contact", "Contact", [
      ...meta,
      str("kicker", "Kicker"),
      str("heading", "Heading"),
      text("intro", "Intro"),
      str("emailHeading", "Email heading"),
      str("includeHeading", "What to include heading"),
      lines("include", "What to include"),
      text("includeNote", "What to include note"),
      str("areaHeading", "Service area heading"),
      text("area", "Service area"),
    ]),
  ]),
  files("technologies_services", "Technologies: Services", "technologies", [
    file("technologies", "services", "Services", [
      ...meta,
      str("kicker", "Kicker"),
      str("heading", "Heading"),
      str("treeRoot", "Services tree root"),
      str("ctaButton", "Contact button"),
      list("items", "Services", [
        serviceId,
        str("title", "Title"),
        text("short", "Short description", { hint: "Plain text. Also shown in the services tree on the home page." }),
        md("body", "Details"),
      ]),
    ]),
  ]),
];

const strategies = [
  files("strategies_pages", "Strategies: Pages", "strategies", [
    file("strategies", "home", "Home", [
      ...meta,
      str("kicker", "Kicker"),
      str("headLead", "Headline start"),
      str("headEm", "Headline highlighted words"),
      text("intro", "Intro"),
      str("readoutCommand", "Readout command"),
      readout("status"),
      str("servicesHeading", "Services heading"),
      str("detailsLink", "Details link text"),
      str("serveHeading", "Who it is for heading"),
      lines("serve", "Who it is for"),
      ...cta,
    ]),
    file("strategies", "contact", "Contact", [
      ...meta,
      str("kicker", "Kicker"),
      str("heading", "Heading"),
      text("intro", "Intro"),
      str("emailHeading", "Email heading"),
      str("includeHeading", "What to include heading"),
      lines("include", "What to include"),
      str("noteLabel", "Note label"),
      text("note", "Note"),
    ]),
    file("strategies", "research", "Research index", [
      ...meta,
      str("kicker", "Kicker"),
      str("heading", "Heading"),
      text("intro", "Intro"),
      str("emptyText", "Text when nothing is published"),
      str("pdfLink", "PDF link text"),
      str("backLink", "Back link text"),
    ]),
  ]),
  files("strategies_services", "Strategies: Services", "strategies", [
    file("strategies", "services", "Services", [
      ...meta,
      str("kicker", "Kicker"),
      str("heading", "Heading"),
      ...cta,
      list("items", "Services", [
        serviceId,
        str("title", "Title"),
        text("short", "Short description", { hint: "Plain text. Also shown on the home page card." }),
        md("body", "Details", { hint: `${LINK_HINT} Shown on the services page right after the short description.` }),
        str("command", "Readout command"),
        list("readout", "Readout", [str("label", "Label"), str("value", "Value")]),
      ]),
    ]),
  ]),
  folder("strategies_research", "Strategies: Research", "strategies", "research", [
    str("title", "Title"),
    date("date", "Date"),
    { name: "type", label: "Type", widget: "select", options: ["Methodology", "Research paper", "Poll results"] },
    text("summary", "Summary", { required: false }),
    {
      name: "pdf", label: "PDF", widget: "file", required: false,
      media_folder: "/content/strategies/uploads", public_folder: "/uploads",
      hint: "Optional. Adds a download link under the entry.",
    },
    draft,
    body("Body", { required: false }),
  ]),
];

const newsroom = [
  folder("newsroom_investigations", "Newsroom: Investigations", "newsroom", "investigations", [
    str("title", "Title"),
    date("date", "Published"),
    date("updated", "Updated", { required: false, default: "", hint: "Optional. Leave empty until the report changes." }),
    str("case_number", "Case number", {
      pattern: ["^[0-9]+$", "Use digits only."],
      hint: "Digits only, such as 0004. Shown as CASE NO. 0004.",
    }),
    str("location", "Location", { required: false, hint: "Such as East Palatka, FL" }),
    { name: "tags", label: "Tags", widget: "list", required: false, hint: "Separate tags with commas." },
    { name: "status", label: "Status", widget: "select", options: ["Active", "Closed", "Updated"], default: "Active" },
    text("summary", "Summary", { required: false }),
    list("sources", "Sources", [
      str("label", "Label"),
      str("url", "Link", { required: false, hint: "Full https:// link, or a site path such as /standards/" }),
    ], { required: false }),
    draft,
    { name: "custom_template", label: "Custom template", widget: "hidden", required: false },
    body("Body", {
      required: false,
      hint: `${LINK_HINT} Case files with a custom page (such as East Palatka) ignore this field.`,
    }),
  ]),
  folder("newsroom_commentary", "Newsroom: Commentary", "newsroom", "commentary", [
    str("title", "Title"),
    date("date", "Date"),
    text("summary", "Summary", { required: false }),
    draft,
    body("Body"),
  ]),
  files("newsroom_pages", "Newsroom: Page text", "newsroom", [
    file("newsroom", "home", "Home", [
      ...meta,
      str("kicker", "Kicker"),
      str("headLead", "Headline start"),
      str("headEm", "Headline highlighted words"),
      str("headTail", "Headline end", { required: false, hint: "Optional words after the highlighted words." }),
      text("intro", "Intro"),
      str("readoutCommand", "Readout command"),
      readout("status"),
      str("latestHeading", "Latest investigation heading"),
      str("latestEmpty", "Text when no investigation is published"),
      str("moreHeading", "More from the newsroom heading"),
      list("moreCards", "More from the newsroom cards", [
        str("id", "File label"),
        ...titleText,
        str("link", "Link text"),
        str("href", "Link target", { pattern: ["^/", "Start with / for a page on this site."], hint: "A page on this site, such as /standards/" }),
      ]),
      str("tipsHeading", "Tips heading"),
      text("tipsIntro", "Tips intro"),
      object("tips", "Tip channels", [
        object("signal", "Signal", titleText, { hint: "The page adds the Signal handle." }),
        object("email", "Email", titleText, { hint: "The page adds the email address." }),
        object("records", "Public records", titleText),
        text("closing", "Closing note"),
      ]),
    ]),
    file("newsroom", "investigations", "Investigations index", [
      ...meta,
      str("kicker", "Kicker"),
      str("heading", "Heading"),
      text("intro", "Intro"),
      str("publishedHeading", "Published work heading"),
      str("emptyText", "Text when nothing is published"),
      str("openLink", "Open case file link text"),
      str("methodHeading", "Methodology heading"),
      md("method", "Methodology"),
      str("labHeading", "Verification lab heading"),
      text("labIntro", "Verification lab intro"),
      list("labChecks", "Verification lab checks", titleText),
      md("labClosing", "Verification lab closing note"),
      str("recordsHeading", "Public records heading"),
      md("records", "Public records text"),
      str("recordsButton", "Public records button"),
      str("tipsHeading", "Tips heading"),
      str("backLink", "Back link text on reports"),
      str("sourcesHeading", "Sources heading on reports"),
    ]),
    file("newsroom", "commentary", "Commentary index", [
      ...meta,
      str("kicker", "Kicker"),
      str("heading", "Heading"),
      text("intro", "Intro"),
      str("emptyText", "Text when nothing is published"),
      str("readLink", "Read link text"),
      str("backLink", "Back link text on pieces"),
    ]),
  ]),
  files("newsroom_stand", "Newsroom: What We Stand For", "newsroom", [
    file("newsroom", "stand", "What we stand for", [
      ...meta,
      str("kicker", "Kicker"),
      str("heading", "Heading"),
      md("intro", "Intro"),
      str("valuesHeading", "Values heading"),
      list("values", "Values", titleText),
      str("positionsHeading", "Technology positions heading"),
      list("positions", "Technology positions", titleText),
      ...cta,
    ]),
  ]),
  files("newsroom_standards", "Newsroom: Standards", "newsroom", [
    file("newsroom", "standards", "Standards and disclosure", [
      ...meta,
      str("kicker", "Kicker"),
      str("heading", "Heading"),
      text("intro", "Intro"),
      list("sections", "Sections", [
        str("heading", "Heading"),
        md("body", "Body", { required: false }),
        list("panels", "Panels", [str("label", "Label"), str("title", "Title"), md("text", "Text")], { required: false }),
      ], { hint: "The client firewall section is fixed and always follows these sections." }),
      text("firewallNote", "Note under the client firewall"),
      str("whoHeading", "Who runs it heading"),
      md("who", "Who runs it"),
      str("contactHeading", "Contact heading"),
      text("contactIntro", "Contact intro"),
    ]),
  ]),
];

const mediaSite = [
  folder("media_episodes", "Media: Podcast episodes", "media", "episodes", [
    str("title", "Title"),
    { name: "episode", label: "Episode number", widget: "number", value_type: "int", min: 1 },
    date("date", "Date"),
    str("url", "Episode link", {
      required: false,
      hint: "Spotify, Apple Podcasts, YouTube, or Buzzsprout episode link. Other https:// links show a Listen button.",
    }),
    draft,
    body("Show notes", { required: false }),
  ]),
  folder("media_videos", "Media: Videos", "media", "videos", [
    str("title", "Title"),
    date("date", "Date"),
    str("url", "YouTube link", {
      required: false,
      hint: "A YouTube video link. Other https:// links show a Watch button.",
    }),
    text("summary", "Summary", { required: false }),
    draft,
    body("Description", { required: false }),
  ]),
  files("media_pages", "Media: Page text", "media", [
    file("media", "home", "Home", [
      ...meta,
      str("kicker", "Kicker"),
      str("headLead", "Headline start"),
      str("headEm", "Headline highlighted words"),
      text("intro", "Intro"),
      str("readoutCommand", "Readout command"),
      readout("status"),
      str("channelsHeading", "Channels heading"),
      list("channels", "Channel cards", [
        str("id", "Label"),
        ...titleText,
        str("link", "Link text"),
        str("href", "Link target", { pattern: ["^/", "Start with / for a page on this site."], hint: "A page on this site, such as /podcast/" }),
      ]),
      str("latestHeading", "Latest heading"),
      str("contactHeading", "Contact heading"),
      text("contactText", "Contact text"),
      str("contactButton", "Contact button"),
    ]),
    file("media", "podcast", "Podcast", [
      ...meta,
      str("kicker", "Kicker"),
      str("heading", "Heading"),
      text("intro", "Intro"),
      str("showUrl", "Show link", { required: false, hint: "Optional. The show's page on Spotify, Apple Podcasts, or another app. Adds a button when set." }),
      str("showButton", "Show link button"),
      str("statusHeading", "Show status heading"),
      str("statusCommand", "Show status command"),
      list("status", "Show status", [str("label", "Label"), str("value", "Value")],
        { hint: "Shown until the first episode is published." }),
      text("statusNote", "Show status note"),
      str("episodesHeading", "Episodes heading"),
      str("episodeLink", "Episode link text"),
      str("listenLink", "Listen button text"),
      str("backLink", "Back link text on episodes"),
      str("contactHeading", "Contact heading"),
      text("contactText", "Contact text"),
      str("contactButton", "Contact button"),
    ]),
    file("media", "videos", "Videos", [
      ...meta,
      str("kicker", "Kicker"),
      str("heading", "Heading"),
      text("intro", "Intro"),
      str("channelUrl", "YouTube channel link", { required: false, hint: "Optional. Adds a subscribe button when set." }),
      str("channelButton", "Channel button"),
      str("statusHeading", "Channel status heading"),
      str("statusCommand", "Channel status command"),
      list("status", "Channel status", [str("label", "Label"), str("value", "Value")],
        { hint: "Shown until the first video is published." }),
      text("statusNote", "Channel status note"),
      str("videosHeading", "Videos heading"),
      str("videoLink", "Video link text"),
      str("watchLink", "Watch button text"),
      str("backLink", "Back link text on videos"),
    ]),
  ]),
];

export const collections = [hq, ...technologies, ...strategies, ...newsroom, ...mediaSite];

export function cmsConfig(config, preview) {
  const backend = preview
    ? { name: "test-repo" }
    : {
      name: "github",
      repo: config.cms.repo,
      branch: config.cms.branch,
      auth_endpoint: "api/auth",
      ...(config.cms.baseUrl ? { base_url: config.cms.baseUrl } : {}),
    };
  return {
    backend,
    media_folder: "/content/hq/uploads",
    public_folder: "/uploads",
    collections,
  };
}
