Mobile UI build

Button source: https://ui.shadcn.com/r/styles/new-york/button.json (shadcn/ui, MIT).
The original component is rendered with React at build time; existing browser handlers own interactions. No React runtime or external assets are loaded on phones.

Run npm ci in this directory, then node build.mjs ../../server/public and npx @tailwindcss/cli -i input.css -o ../../server/public/mobile-ui.css --minify.
The CSS uses live Omarchy variables from the existing theme reader.
