module.exports = {
  layout: "spec",
  // Keep the synced text out of Liquid so the frozen pages render exactly as released.
  templateEngineOverride: "md",
  mermaid: true,
  stylesheets: ["/guide.css?v=20261210", "/spec.css?v=20261210"],
  scripts: ["/js/section-nav.js?v=20261210", "/js/spec.js?v=20261210b"],
  description: "Technical specification for the Sendspin music experience protocol.",
  eleventyComputed: {
    permalink: (data) => `/spec/${data.version}/`,
    noindex: (data) => data.version !== data.specVersions[0].version,
    title: (data) => `Sendspin Protocol Specification ${data.version}`,
  },
};
