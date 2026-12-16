// H1 lockstep test: the JSON Schema must accept exactly what the code reads.
import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020"; // draft 2020-12 dialect (schema uses `contains` in `if`)
import { describe, it, expect } from "vitest";

const schema = JSON.parse(readFileSync("schemas/catalog.schema.json", "utf8"));
const example = JSON.parse(readFileSync("catalog/catalog.example.json", "utf8"));
const live = JSON.parse(readFileSync("catalog/catalog.json", "utf8"));
const ajv = new Ajv2020({ strict: false });

describe("catalog schema", () => {
  it("validates catalog.example.json", () => {
    const ok = ajv.validate(schema, example);
    if (!ok) console.error(ajv.errors);
    expect(ok).toBe(true);
  });
  it("validates catalog.json", () => {
    const ok = ajv.validate(schema, live);
    if (!ok) console.error(ajv.errors);
    expect(ok).toBe(true);
  });
  it("requires firefox_id when targets includes firefox", () => {
    const entry = JSON.parse(JSON.stringify(example.extensions[0]));
    delete entry.firefox_id;
    const bad = { ...example, extensions: [entry] };
    expect(ajv.validate(schema, bad)).toBe(false);
  });
});
