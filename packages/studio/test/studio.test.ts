import { describe, expect, it } from "vitest";
import { ingestSharedModel } from "../src/App";
import { CANONICAL_LIBRARY_MODEL } from "../src/sampleModel";

describe("@simway/spica-studio", () => {
  it("ingests a JSON model from a share URL", () => {
    const encoded = btoa(JSON.stringify(CANONICAL_LIBRARY_MODEL))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
    const model = ingestSharedModel(`https://spica.simway.io/studio?adm=${encoded}`);
    expect(model?.domainName).toBe(CANONICAL_LIBRARY_MODEL.domainName);
  });

  it("ingests a JSON model from a #spec= share URL", () => {
    const encoded = encodeURIComponent(btoa(JSON.stringify(CANONICAL_LIBRARY_MODEL)));
    const model = ingestSharedModel(`https://spica.simway.io/#spec=${encoded}`);
    expect(model?.domainName).toBe(CANONICAL_LIBRARY_MODEL.domainName);
  });

  it("ingests a JSON model from a ?spec= share URL", () => {
    const encoded = encodeURIComponent(btoa(JSON.stringify(CANONICAL_LIBRARY_MODEL)));
    const model = ingestSharedModel(`https://spica.simway.io/studio?spec=${encoded}`);
    expect(model?.domainName).toBe(CANONICAL_LIBRARY_MODEL.domainName);
  });

  it("returns null for an invalid share URL", () => {
    expect(ingestSharedModel("https://spica.simway.io/studio?adm=not-json")).toBeNull();
  });
});
