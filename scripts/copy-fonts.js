// Kopiuje pliki fontów z paczek Fontsource (node_modules) do dist/fonts,
// skąd ładuje je strona. Tylko zestawy "latin" i "latin-ext" (polskie znaki).
// Uruchamiane automatycznie przez `npm run build` i `npm run dev`.

const fs = require("fs");
const path = require("path");

const FONTS = [
  "@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2",
  "@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-ext-wght-normal.woff2",
  "@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2",
  "@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-ext-wght-normal.woff2",
];

const root = path.join(__dirname, "..");
const target = path.join(root, "dist", "fonts");

fs.mkdirSync(target, { recursive: true });

for (const file of FONTS) {
  const source = path.join(root, "node_modules", file);
  fs.copyFileSync(source, path.join(target, path.basename(file)));
}

console.log(`Skopiowano ${FONTS.length} pliki fontów do dist/fonts`);
