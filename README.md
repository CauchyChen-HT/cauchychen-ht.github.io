# Ke Chen · Academic homepage

[Visit the website](https://cauchychen-ht.github.io/) · [Publications](https://cauchychen-ht.github.io/publications.html) · [Research](https://cauchychen-ht.github.io/research.html)

Personal academic website for Ke Chen, a PhD student at KAIST. It includes research interests, illustrated journal publications, teaching experience and awards.

## Updating the site

Edit `data/portfolio.json` for the profile and publication list, or `data/experience.json` for experience and awards. Figure files are in `figures/`. Use Node.js 20 or later to run `node build.mjs`, then open `public/index.html`. No npm packages are required.

The repository root includes the deployed HTML for branch-based GitHub Pages hosting. To publish a local rebuild in this mode, copy the generated files from `public/` to the repository root before committing. When Pages uses GitHub Actions, the included workflow builds and deploys directly from the source files.

See [maintenance notes](MAINTENANCE.md) and [original template documentation](docs/original-template.md).
