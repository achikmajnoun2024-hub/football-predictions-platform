import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
const match = source.match(/<script>([\\s\\S]*?)<\\/script>/);
if (!match) throw new Error("Could not find the inline page script in src/index.ts");
new Function(match[1]);
console.log("Inline page JavaScript syntax: OK");
