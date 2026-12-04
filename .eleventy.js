const markdownIt = require("markdown-it");
const markdownItAnchor = require("markdown-it-anchor");
const specVersions = require("./src/_data/specVersions.js");

// GitHub-compatible slugify function
function githubSlugify(str) {
  return str
    .toLowerCase()
    .trim()
    .replace(/<[^>]*>/g, "") // Remove HTML tags
    .replace(/ /g, "-") // Replace each space with hyphen
    .replace(/[^\w-]/g, ""); // Remove non-word chars except hyphens
}

// Chapter slug for the implementation guide: "/build/guide/" -> "welcome",
// "/build/guide/client/pairing/" -> "client-pairing". Used to namespace ids on
// the one-page print view.
function guideSlug(url) {
  const rest = url.replace(/^\/build\/guide\/?/, "").replace(/\/$/, "");
  return rest ? rest.replace(/\//g, "-") : "welcome";
}

function sortedGuideChapters(api) {
  const items = api.getFilteredByTag("guide");
  const seen = new Map();
  for (const item of items) {
    const order = item.data.order;
    if (typeof order !== "number") {
      throw new Error(`${item.inputPath}: guide chapters need a numeric 'order'`);
    }
    if (seen.has(order)) {
      throw new Error(`${item.inputPath}: guide order ${order} is also used by ${seen.get(order)}`);
    }
    seen.set(order, item.inputPath);
  }
  return items.sort((a, b) => a.data.order - b.data.order);
}

module.exports = function (eleventyConfig) {
  // Map every file in public/ to the dist root (e.g. public/style.css -> dist/style.css).
  // Eleventy's --watch picks up edits automatically; no `cp -r public dist` needed in scripts.
  eleventyConfig.addPassthroughCopy({ public: "/" });

  // The dev server ignores Netlify's _redirects, so mirror the spec redirects.
  eleventyConfig.setServerOptions({
    middleware: [
      (req, res, next) => {
        const path = req.url.split("?")[0].replace(/\/$/, "");
        if (path === "/spec") res.writeHead(302, { Location: specVersions()[0].url });
        else if (path === "/build/spec") res.writeHead(301, { Location: "/spec/1.0.0-rc1/" });
        else return next();
        res.end();
      },
    ],
  });

  // Implementation guide: chapters are the pages tagged `guide`, ordered by
  // `order` and grouped into sidebar sections by `section` (first appearance wins).
  eleventyConfig.addCollection("guideChapters", sortedGuideChapters);
  eleventyConfig.addCollection("guideSections", (api) => {
    const sections = [];
    for (const item of sortedGuideChapters(api)) {
      const name = item.data.section || "";
      let section = sections.find((s) => s.name === name);
      if (!section) sections.push((section = { name, chapters: [] }));
      section.chapters.push(item);
    }
    return sections;
  });

  eleventyConfig.addFilter("guideSlug", guideSlug);

  // H2 headings of a rendered chapter, for the "on this page" list in the sidebar.
  eleventyConfig.addFilter("guideHeadings", (html) => {
    const headings = [];
    const re = /<h2[^>]*\sid="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g;
    let match;
    while ((match = re.exec(html))) {
      const text = match[2].replace(/<[^>]+>/g, "").replace(/^#\s*/, "").trim();
      headings.push({ id: match[1], text });
    }
    return headings;
  });

  // H2 sections of a spec version with their h3 and h4 subsections, grouped into the
  // parts its front matter lists. A part starts at the h2 whose upstream slug matches,
  // with or without a section number.
  eleventyConfig.addFilter("specToc", (html, parts) => {
    const groups = [];
    for (const [, level, id, inner] of html.matchAll(/<h([234])[^>]*\sid="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/g)) {
      const text = inner.replace(/<(?!\/?code>)[^>]+>/g, "").replace(/^#\s*/, "").trim();
      if (level !== "2") {
        if (!groups.length) throw new Error(`Spec heading #${id} comes before the first part`);
        groups.at(-1).headings.at(-1).subs.push({ id, text, level });
        continue;
      }
      const slug = inner.match(/<a id="(?!section-)([^"]+)">/)?.[1] ?? id;
      const part = parts.find((p) => p.start === slug);
      if (part) groups.push({ name: part.name, headings: [] });
      if (!groups.length) throw new Error(`Spec heading #${id} comes before the first part`);
      groups.at(-1).headings.push({ id, text, subs: [] });
    }
    for (const part of parts) {
      if (!groups.some((g) => g.name === part.name)) {
        throw new Error(`Spec part ${part.name} starts at #${part.start}, which is not an h2`);
      }
    }
    return groups;
  });

  // Prepare a chapter for the one-page view: demote headings one level so the
  // chapter title can be the h2, namespace ids so chapters cannot collide, and
  // turn links between chapters into in-page anchors.
  eleventyConfig.addFilter("guidePrintContent", (html, url) => {
    const prefix = guideSlug(url);
    return html
      .replace(/<(\/?)h([1-5])\b/g, (m, slash, level) => `<${slash}h${Number(level) + 1}`)
      .replace(/\sid="([^"]+)"/g, (m, id) => ` id="${prefix}--${id}"`)
      .replace(/href="#([^"]+)"/g, (m, id) => `href="#${prefix}--${id}"`)
      .replace(
        /href="\/build\/guide\/(?!all\/)([^"#]*?)\/?(?:#([^"]+))?"/g,
        (m, path, hash) =>
          `href="#${guideSlug(`/build/guide/${path}`)}${hash ? `--${hash}` : ""}"`
      );
  });

  const md = markdownIt({ html: true }).use(markdownItAnchor, {
    slugify: githubSlugify,
    permalink: markdownItAnchor.permalink.ariaHidden({
      class: "heading-anchor",
      symbol: "#",
      placement: "before",
      space: false,
    }),
  });

  // Spec headings carry the upstream anchors <a id="slug"></a><a id="section-6.1"></a>.
  // Move the section id onto the heading itself, which the "#" link then uses.
  md.core.ruler.before("anchor", "spec_section_ids", (state) => {
    state.tokens.forEach((token, i) => {
      if (token.type !== "heading_open") return;
      const children = state.tokens[i + 1].children;
      const at = children.findIndex(
        (child, j) => /^<a id="section-[^"]+">$/.test(child.content) && children[j + 1]?.content === "</a>"
      );
      if (at < 0) return;
      token.attrSet("id", children[at].content.match(/id="([^"]+)"/)[1]);
      children.splice(at, 2);
    });
  });

  // Convert ```mermaid blocks to <pre class="mermaid">
  const defaultFence = md.renderer.rules.fence;
  md.renderer.rules.fence = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    if (token.info === "mermaid") {
      return `<pre class="mermaid">\n${token.content}</pre>\n`;
    }
    return defaultFence(tokens, idx, options, env, self);
  };

  // Wrap tables in a scroll container. body has overflow-x: hidden, so a table
  // wider than the viewport is clipped with no way to reach the rest of it.
  md.renderer.rules.table_open = () =>
    '<div class="table-scroll" tabindex="0">\n<table>\n';
  md.renderer.rules.table_close = () => "</table>\n</div>\n";

  eleventyConfig.setLibrary("md", md);

  return {
    dir: {
      input: "src",
      output: "dist",
    },
  };
};
