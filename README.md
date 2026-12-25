# Rahul Biswas

My portfolio: projects, videos and photographs.

**Live:** [rahul-biswas-portfolio.pages.dev](https://rahul-biswas-portfolio.pages.dev/)

## How it's built

Plain HTML, CSS and JavaScript, bundled with Vite and hosted on Cloudflare Pages. No framework.

- **ASCII video:** a WebGL shader turns a small looping clip into coloured characters (`src/scripts/renderers/ascii-background.js`). It has three levels of detail, picked from the device and changeable on the page, and it steps down by itself when frames are missed. Without WebGL it falls back to a coarser canvas.
- **The sky:** starts at the visitor's own time of day and can be dragged to any other (`src/scripts/features/sky.js`).
- **Project board:** each picture is a short function that decides which dots are lit. One board follows the list and redraws itself for each project (`src/scripts/features/covers.js`).
- **Photographs:** a contact sheet, served by Cloudinary at the size each screen needs. The viewer can show any photo as characters, with the same shader as the sky (`src/scripts/features/gallery.js`).
- **Grease pencil:** the loop drawn around photos and films (`src/scripts/features/pencil.js`).
- **Contact form:** a Pages Function passes messages to Web3Forms (`functions/api/contact.ts`).

## Running it

```sh
npm install
npm run dev
```

`npm run build` writes the site to `dist/`. Anything merged to `main` is published by Cloudflare Pages.
