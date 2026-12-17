# Rahul Biswas

My portfolio: projects, videos and photographs.

**Live:** [rahul-biswas-portfolio.pages.dev](https://rahul-biswas-portfolio.pages.dev/)

## How it's built

Plain HTML, CSS and JavaScript, bundled with Vite and hosted on Cloudflare Pages. No framework.

- **ASCII video:** a WebGL shader turns a small looping clip into coloured characters (`src/scripts/renderers/ascii-background.js`). Without WebGL it falls back to a coarser canvas, and it lowers its own quality on slow devices.
- **Project covers:** each one is a short function that decides which dots are lit (`src/scripts/features/covers.js`).
- **Photographs:** served by Cloudinary at the size each screen needs (`src/scripts/features/gallery.js`).
- **Contact form:** a Pages Function passes messages to Web3Forms (`functions/api/contact.ts`).

## Running it

```sh
npm install
npm run dev
```

`npm run build` writes the site to `dist/`. Anything merged to `main` is published by Cloudflare Pages.
