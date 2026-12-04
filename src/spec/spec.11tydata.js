module.exports = {
  layout: "base",
  // Keep the synced text out of Liquid so the frozen pages render exactly as released.
  templateEngineOverride: "md",
  mermaid: true,
  stylesheets: ["/spec.css?v=20261204"],
  scripts: ["/js/spec.js?v=20261204"],
  description: "Technical specification for the Sendspin music experience protocol.",
  eleventyComputed: {
    permalink: (data) => `/spec/${data.version}/`,
    title: (data) => `Sendspin Protocol Specification ${data.version}`,
  },
};
