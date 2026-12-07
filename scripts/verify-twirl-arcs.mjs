// Verify the modern auto-Twirl arc coverage against renderer.js's own functions.
// Usage: node scripts/verify-twirl-arcs.mjs
//
// The plugin is a single browser IIFE, so extract the two pure functions from
// renderer.js and execute the real source instead of duplicating the algorithm.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const rendererPath = path.resolve(here, "..", "renderer.js");
const source = fs.readFileSync(rendererPath, "utf8");

function extractFunction(name) {
  const marker = "function " + name + "(";
  const start = source.indexOf(marker);
  if (start < 0) throw new Error("function not found: " + name);
  const brace = source.indexOf("{", start);
  if (brace < 0) throw new Error("body not found: " + name);
  let depth = 0;
  for (let i = brace; i < source.length; i++) {
    const ch = source[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error("unbalanced function: " + name);
}

const wrap360 = (v) => ((v % 360) + 360) % 360;
const MIDSPIN = 999;
const DP_MIN_TRAVEL = 15;
const SPECIAL_ANGLE_OFFSET = { 555: 72, 666: -72, 777: 52, 888: -52 };
const round2 = (v) => Math.round(v * 100) / 100;
const panelLog = () => {};

const factory = new Function(
  "wrap360",
  "MIDSPIN",
  "DP_MIN_TRAVEL",
  "SPECIAL_ANGLE_OFFSET",
  "round2",
  "panelLog",
  extractFunction("resolveMultiTurn") +
    "\n" +
    extractFunction("effectiveMultiAngle") +
    "\n" +
    extractFunction("buildAngleData") +
    "\n" +
    extractFunction("computeAutoTwirlArc") +
    "\n" +
    extractFunction("computeTileArcs") +
    "\n" +
    extractFunction("checkArcTiming") +
    "\nreturn { buildAngleData, computeAutoTwirlArc, computeTileArcs, checkArcTiming };",
);
const { buildAngleData, computeAutoTwirlArc, computeTileArcs, checkArcTiming } = factory(
  wrap360,
  MIDSPIN,
  DP_MIN_TRAVEL,
  SPECIAL_ANGLE_OFFSET,
  round2,
  panelLog,
);

let failed = 0;
function check(name, condition, detail) {
  if (condition) {
    console.log("PASS", name, detail || "");
  } else {
    failed++;
    console.error("FAIL", name, detail || "");
  }
}

function close(a, b, eps = 1e-6) {
  return Math.abs(a - b) <= eps;
}

function assertNoLate(name, angleData, targets, expectExact) {
  const twirls = computeAutoTwirlArc(angleData, targets);
  const arcs = computeTileArcs(angleData, twirls);
  const late = [];
  const miss = [];
  for (let i = 1; i < angleData.length; i++) {
    if (arcs[i] > targets[i] + 1e-6) {
      late.push(i + ":" + arcs[i].toFixed(3) + ">" + targets[i].toFixed(3));
    }
    if (expectExact && !close(arcs[i], targets[i])) {
      miss.push(i + ":" + arcs[i].toFixed(3) + "!=" + targets[i].toFixed(3));
    }
  }
  check(
    name + " no late",
    late.length === 0,
    late.length ? late.join(" ") : "twirls=" + twirls.length,
  );
  if (expectExact) {
    check(name + " exact", miss.length === 0, miss.length ? miss.join(" ") : "");
  }
  return { twirls, arcs };
}

function makeRun(diff, step, group, count) {
  const angleData = [0];
  const targets = [0];
  for (let k = 0; k < count; k++) {
    const groupIndex = Math.floor(k / group);
    const sign = groupIndex % 2 === 0 ? 1 : -1;
    angleData.push(wrap360(angleData[angleData.length - 1] + sign * step));
    targets.push(diff);
  }
  return { angleData, targets };
}

// 1. 6th-note rapid run: 60° turns, flip every 3 tiles.
{
  const { angleData, targets } = makeRun(2 / 3, 60, 3, 18);
  const { twirls } = assertNoLate("6th rapid run", angleData, targets, true);
  check("6th rapid run has twirls", twirls.length > 0, "twirls=" + twirls.length);
}

// 2. 8th-note rapid run: 90° turns, flip every 2 tiles.
{
  const { angleData, targets } = makeRun(0.5, 90, 2, 18);
  assertNoLate("8th rapid run", angleData, targets, true);
}

// 3. 16th-note rapid run: 135° turns, flip every 2 tiles.
{
  const { angleData, targets } = makeRun(0.25, 135, 2, 18);
  assertNoLate("16th rapid run", angleData, targets, true);
}

// 4. Layout / mirror flipped 45° turn: 0.75 beat.
{
  const angleData = [0, 45, 0, 45];
  const targets = [0, 0.75, 0.75, 0.75];
  assertNoLate("45° flipped turn", angleData, targets, true);
}

// 5. Straight + hairpin: Twirl does not change arc; must not be added.
{
  const straight = assertNoLate("straight", [0, 0, 0], [0, 1, 1], true);
  check("straight has no twirl", straight.twirls.length === 0, JSON.stringify(straight.twirls));

  const hairpin = assertNoLate("hairpin", [0, 180, 0], [0, 2, 2], true);
  check("hairpin has no twirl", hairpin.twirls.length === 0, JSON.stringify(hairpin.twirls));
}

// 6. Long beat 1.5: -90° turn is already the long arc; no extra Twirl.
{
  const angleData = [0, 270, 180, 90, 0];
  const targets = [0, 1.5, 1.5, 1.5, 1.5];
  const result = assertNoLate("long beat 1.5", angleData, targets, true);
  check("long beat has no twirl", result.twirls.length === 0, JSON.stringify(result.twirls));
}

// 7. Long beat + small turn: keep the old no-Twirl path if arc is not late.
{
  // diff 1.25 -> step -45; short and long arcs are both <= target.
  const angleData = [0, 315, 270, 225];
  const targets = [0, 1.25, 1.25, 1.25];
  const result = assertNoLate("long beat 1.25 small turn", angleData, targets, false);
  check("long 1.25 no twirl", result.twirls.length === 0, JSON.stringify(result.twirls));
}

// 8. Multi fold block: 165° turn, target 15/180.
{
  const angleData = [0, 165, 330];
  const targets = [0, 15 / 180, 15 / 180];
  assertNoLate("multi fold", angleData, targets, true);
}

// 9. Long beat + small turn already too long: the guard should fix it.
{
  const angleData = [0, 315, 345];
  const targets = [0, 0.75, 1.05];
  const result = assertNoLate("long small too-long guard", angleData, targets, false);
  check(
    "guard added twirl at floor 2",
    result.twirls.indexOf(2) >= 0,
    JSON.stringify(result.twirls),
  );
}

// 10. checkArcTiming must report a deliberately late segment.
{
  const warnings = checkArcTiming(
    [0, 1],
    [0, 1],
    [0, 1],
    () => 1,
    [0, 1],
    [0, 270], // -90° turn without Twirl = 1.5 beats, target 1
    [],
    [0, 1],
  );
  check("late arc detected", warnings.length > 0, warnings.join(" | "));
}

// 11. Integration: buildAngleData's floorTargetArc + checkArcTiming on multi/midspin.
function makeCfg(extra) {
  return Object.assign(
    {
      coreModel: "modern",
      rapidRuns: false,
      multiTurn: "auto",
      legacyDoubleTwirl: false,
      beatTracks: {},
    },
    extra || {},
  );
}

function runBuilt(name, beats, counts, multiPlan, diffTable, extra) {
  const built = buildAngleData(beats, counts, multiPlan, () => 1, null, diffTable, makeCfg(extra));
  const twirls = computeAutoTwirlArc(built.angleData, built.floorTargetArc);
  const warnings = checkArcTiming(
    beats,
    built.beatFloor,
    built.mainFloor,
    () => 1,
    diffTable,
    built.angleData,
    twirls,
    built.floorTargetArc,
  );
  check(name + " no arc warnings", warnings.length === 0, warnings.join(" | "));
}

{
  runBuilt(
    "build: multi short",
    [0, 1, 2, 3, 4, 5, 6, 7],
    { 5: 3 },
    { 5: { multiType: "multi", maxKeys: 3, angle: 15 } },
    [0, 1, 1, 1, 1, 1, 1, 1],
  );
  runBuilt(
    "build: multi long",
    [0, 1, 2, 3, 4, 5, 6, 7],
    { 5: 3 },
    { 5: { multiType: "multi", maxKeys: 3, angle: 30 } },
    [0, 1, 1, 1, 1, 1.25, 1.25, 1],
  );
  runBuilt(
    "build: midspin",
    [0, 1, 2, 3, 4, 5, 6, 7],
    { 5: 3 },
    { 5: { multiType: "midspin", maxKeys: 3, angle: 15 } },
    [0, 1, 1, 1, 1, 1.5, 1.25, 1],
  );
  runBuilt(
    "build: multi then 6th",
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    { 5: 3 },
    { 5: { multiType: "multi", maxKeys: 3, angle: 30 } },
    [0, 1, 1, 1, 1, 1.25, 2 / 3, 2 / 3, 2 / 3, 2 / 3],
    { rapidRuns: true },
  );
}

if (failed) {
  console.error(failed + " check(s) failed");
  process.exit(1);
}
console.log("all twirl arc checks passed");
