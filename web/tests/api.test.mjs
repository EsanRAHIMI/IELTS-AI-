import test from "node:test";
import assert from "node:assert/strict";

test("production requests use the site origin and preserve the API prefix", async t => {
  globalThis.window = {
    location: { origin: "https://study.example", pathname: "/" },
    localStorage: { getItem: () => null },
  };
  t.after(() => { delete globalThis.window; });
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ ok: true }));
  process.env.NODE_ENV = "production";
  for (const [base, expected] of [
    ["", "https://study.example/api"],
    ["/api/", "https://study.example/api"],
    ["https://service.example/api/", "https://service.example/api"],
  ]) {
    process.env.NEXT_PUBLIC_API_BASE_URL = base;
    const { api } = await import("../lib/api.ts?base=" + encodeURIComponent(base));
    await api("/study/daily-plan", { query: { page: 1 } });
    assert.equal(fetch.mock.calls.at(-1).arguments[0], expected + "/study/daily-plan?page=1");
  }
});
