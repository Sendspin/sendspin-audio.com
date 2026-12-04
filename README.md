# Sendspin Protocol Website

Official website for the Sendspin music experience protocol, built with [Eleventy](https://www.11ty.dev/).

## Development

### Prerequisites

- Node.js (version pinned in `.nvmrc`)
- npm

### Setup

```bash
npm install
```

### Local Development

To run a local development server:

```bash
./script/develop
```

The site will be available at http://localhost:5005

### Build

To build the site for production:

```bash
./script/build
```

The built site will be in the `dist/` directory.

### Updating the specification

The website publishes each released version of the specification at
`/spec/<version>/`, and its Markdown at `/spec/<version>/spec.md`, while [Sendspin/spec](https://github.com/Sendspin/spec)
also contains development work. `/spec/` redirects to the latest version, the
one with the newest release date. Add or refresh a version by its release tag:

```bash
./script/sync-spec 1.0.0-rc2
```

The script writes `src/spec/<tag>.md`. Its front matter records the tag, the
release date, the full commit ID and the sidebar groups, which follow the
upstream source files. The body is the specification copied exactly, omitting
only the upstream generated-file notice and top-level title (the website
supplies its own title). Edit the specification in the upstream repository,
then run this script to update the website copy.

To verify that a version matches its release without changing any files:

```bash
./script/sync-spec 1.0.0-rc2 --check
```

Both commands require network access. Check mode exits nonzero on a mismatch or
a fetch error. Neither command runs in CI or during the production build; the
build uses the checked-in specification. Syncing is an explicit step before
committing a release update.

## Deployment

The site deploys automatically to Netlify when changes are pushed to the `main` branch. Netlify's Git integration runs the build; there is no workflow file or `netlify.toml` in the repo, so the build command and publish directory are set in the Netlify dashboard.

Redirects live in `src/_redirects.liquid`, which builds `_redirects` at the site root.

## Project Structure

```
.
├── src/                       # Source files
│   ├── _data/                 # Footer links, allowed referrers
│   ├── _includes/             # Layout, brand markup, SVG icons
│   │   ├── base.html          # Main layout template
│   │   ├── guide.html         # Implementation guide layout (sidebar, pager)
│   │   └── spec.html          # Spec layout (sections sidebar, versions)
│   ├── build/                 # Builder section, served at /build/
│   │   ├── index.md           # Section hub
│   │   ├── manufacturers.md   # Why build on Sendspin
│   │   ├── guide/             # Implementation guide, one file per chapter
│   │   │   ├── guide.11tydata.json  # Layout, tag and stylesheet for every chapter
│   │   │   └── all.html       # One-page / print view
│   │   └── sdks.md            # SDKs and libraries
│   ├── spec/                  # One file per spec release, served at /spec/<version>/
│   ├── spec-markdown.liquid   # Each spec release as Markdown at /spec/<version>/spec.md
│   ├── _redirects.liquid      # Netlify redirects
│   ├── index.html             # Homepage
│   └── 404.html
├── public/                    # Static assets, copied to the site root
│   ├── style.css              # Tokens, chrome, and shared primitives
│   ├── homepage.css           # Homepage section styles
│   ├── guide.css              # Implementation guide layout, callouts, print
│   ├── spec.css               # Spec page additions to guide.css
│   ├── videos/                # Pairing walkthroughs recorded by ma-pairing-e2e
│   ├── js/                    # Live demo card, mermaid, spec links
│   └── images/                # Images and partner logos
├── script/                    # Build scripts
│   ├── build                  # Production build
│   ├── develop                # Development server
│   └── sync-spec              # Add, refresh or check a spec version
└── dist/                      # Built site (generated)
```

## Built With

- [Eleventy](https://www.11ty.dev/) - Static site generator
- Netlify - Hosting

## License

TODO: Add license information
