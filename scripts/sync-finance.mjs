import { readFile, writeFile } from "node:fs/promises";
const base = new URL("../", import.meta.url);
const source = (
  await readFile(new URL("lib/finance.ts", base), "utf8")
).replace('from "decimal.js"', 'from "npm:decimal.js@10.6.0"');
const target = new URL("supabase/functions/finance-api/finance.ts", base);
if (process.argv.includes("--check")) {
  if ((await readFile(target, "utf8")) !== source)
    throw new Error(
      "Shared finance logic is out of sync. Run npm run sync:finance.",
    );
} else await writeFile(target, source);

const timeSource = await readFile(new URL("lib/closing-time.ts", base), "utf8");
const timeTarget = new URL(
  "supabase/functions/finance-api/closing-time.ts",
  base,
);
if (process.argv.includes("--check")) {
  if ((await readFile(timeTarget, "utf8")) !== timeSource)
    throw new Error("Closing time logic is out of sync.");
} else await writeFile(timeTarget, timeSource);

const pokemonSource = await readFile(new URL("lib/pokemon.ts", base), "utf8");
const pokemonTarget = new URL(
  "supabase/functions/finance-api/pokemon-model.ts",
  base,
);
if (process.argv.includes("--check")) {
  if ((await readFile(pokemonTarget, "utf8")) !== pokemonSource)
    throw new Error("Pokemon model is out of sync.");
} else await writeFile(pokemonTarget, pokemonSource);

const catalogSource = await readFile(
  new URL("lib/pokemon-catalog.ts", base),
  "utf8",
);
const catalogTarget = new URL(
  "supabase/functions/finance-api/pokemon-catalog.ts",
  base,
);
if (process.argv.includes("--check")) {
  if ((await readFile(catalogTarget, "utf8")) !== catalogSource)
    throw new Error("Pokemon reference catalog is out of sync.");
} else await writeFile(catalogTarget, catalogSource);
