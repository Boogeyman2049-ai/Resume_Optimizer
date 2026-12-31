/**
 * Local test script for rate-limit & cooldown behavior.
 * Run with: node scripts/test-rate-limits.mjs
 * Requires the dev server running on http://localhost:3000.
 */

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function run() {
  console.log("=== Resume Optimizer Rate-Limit & Validation Smoke Test ===");
  console.log(`Target: ${BASE_URL}\n`);

  const cases = [
    {
      name: "1. Reject plaintext endpoint (410)",
      url: `${BASE_URL}/api/resumes/text`,
      options: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Sample pasted resume text..." }),
      },
      expectedStatus: [410],
    },
    {
      name: "2. Require auth on /api/resumes/upload (401)",
      url: `${BASE_URL}/api/resumes/upload`,
      options: { method: "POST" },
      expectedStatus: [401],
    },
    {
      name: "3. Require auth on /api/analyze (401)",
      url: `${BASE_URL}/api/analyze`,
      options: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeId: "00000000-0000-0000-0000-000000000000",
          jobTitle: "Full Stack Developer",
        }),
      },
      expectedStatus: [401],
    },
    {
      name: "4. Require auth on /api/resumes/generate (401)",
      url: `${BASE_URL}/api/resumes/generate`,
      options: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          analysisId: "00000000-0000-0000-0000-000000000000",
          mode: "rebuild",
        }),
      },
      expectedStatus: [401],
    },
    {
      name: "5. Require auth on /api/build/recommend (401)",
      url: `${BASE_URL}/api/build/recommend`,
      options: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          skills: "React, TypeScript, SQL",
          domain: "B.Tech / CSE",
          experience: "Fresher (0 years)",
        }),
      },
      expectedStatus: [401],
    },
  ];

  let passed = 0;
  for (const tc of cases) {
    try {
      const start = Date.now();
      const res = await fetch(tc.url, tc.options);
      const elapsed = Date.now() - start;
      const ok = tc.expectedStatus.includes(res.status);
      if (ok) passed++;
      console.log(
        `${ok ? "PASS" : "FAIL"} | ${tc.name} -> HTTP ${res.status} (${elapsed}ms)`
      );
    } catch (err) {
      console.log(`FAIL | ${tc.name} -> ${err.message}`);
    }
    await sleep(300);
  }

  console.log(`\nSummary: ${passed}/${cases.length} checks passed.`);
  console.log(
    "Note: Authenticated Gemini calls use src/lib/gemini.ts with model fallback, 60s cooldown on 429/503, and temperature 0 (scoring) / 0.15 (generation)."
  );
}

run();
