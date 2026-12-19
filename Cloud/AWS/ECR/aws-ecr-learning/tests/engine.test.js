const test = require("node:test");
const assert = require("node:assert");
const E = require("../src/components/lifecycle-engine.js");

const img = (id, tags, pushed, pulled = null) => ({ id, tags, pushed, pulled });
const rule = (rulePriority, selection, action = { type: "expire" }) => ({ rulePriority, selection, action });
const older = (days, extra) => ({ countType: "sinceImagePushed", countUnit: "days", countNumber: days, ...extra });
const keep = (n, extra) => ({ countType: "imageCountMoreThan", countNumber: n, ...extra });
const tagged = (...p) => ({ tagStatus: "tagged", tagPatternList: p });
const run = (images, ...rules) => E.evaluate(images, { rules });

test("age rule expires only images older than the limit", () => {
  const r = run([img("a", ["dev-1"], 8), img("b", ["dev-2"], 7)], rule(1, older(7, tagged("dev*"))));
  assert.equal(r.a.outcome, "expired");
  assert.equal(r.b.outcome, "retained");
});

test("count rule keeps the newest N", () => {
  const r = run([img("old", ["t1"], 9), img("new", ["t2"], 1)], rule(1, keep(1, tagged("t*"))));
  assert.equal(r.old.outcome, "expired");
  assert.equal(r.new.outcome, "retained");
});

test("higher priority rule protects a matching image from lower rules", () => {
  const r = run([img("p", ["prod-1"], 400)], rule(1, keep(99, tagged("prod*"))), rule(2, older(30, tagged("*"))));
  assert.deepEqual([r.p.outcome, r.p.rule], ["retained", 1]);
});

test("swapping priorities lets the broad rule expire it", () => {
  const r = run([img("p", ["prod-1"], 400)], rule(2, keep(99, tagged("prod*"))), rule(1, older(30, tagged("*"))));
  assert.deepEqual([r.p.outcome, r.p.rule], ["expired", 1]);
});

test("count rule counts images already claimed by a higher rule", () => {
  const images = [img("new", ["a-keep", "x-1"], 1), img("old", ["x-2"], 5)];
  const r = run(images, rule(1, keep(9, tagged("a*"))), rule(2, keep(1, tagged("x*"))));
  assert.equal(r.old.outcome, "expired");
});

test("every pattern in a list must match some tag", () => {
  const images = [img("both", ["prod-1", "web-1"], 50), img("one", ["prod-2"], 50)];
  const r = run(images, rule(1, older(1, tagged("prod*", "web*"))));
  assert.equal(r.both.outcome, "expired");
  assert.equal(r.one.rule, null);
});

test("prefix list and wildcard patterns differ", () => {
  assert.ok(E.matches(["my-prod-1"], tagged("*prod*")));
  assert.ok(!E.matches(["my-prod-1"], { tagStatus: "tagged", tagPrefixList: ["prod"] }));
});

test("untagged rule ignores tagged images", () => {
  const r = run([img("u", [], 20), img("t", ["v1"], 20)], rule(1, older(14, { tagStatus: "untagged" })));
  assert.equal(r.u.outcome, "expired");
  assert.equal(r.t.outcome, "retained");
});

test("sinceImagePulled falls back to push time and can archive", () => {
  const sel = { tagStatus: "any", countType: "sinceImagePulled", countUnit: "days", countNumber: 90 };
  const images = [img("never", ["a"], 100), img("recent", ["b"], 100, 2)];
  const r = run(images, rule(1, sel, { type: "transition", targetStorageClass: "archive" }));
  assert.equal(r.never.outcome, "archived");
  assert.equal(r.recent.outcome, "retained");
});

test("validation rejects what ECR rejects", () => {
  const bad = (...rules) => E.validate({ rules }).join(" ");
  assert.match(bad(rule(1, older(1, { tagStatus: "any" })), rule(2, older(1, { tagStatus: "untagged" }))), /any.*highest/);
  assert.match(bad(rule(1, older(1, tagged("a"))), rule(1, older(1, tagged("b")))), /unique/);
  assert.match(bad(rule(1, older(1, { tagStatus: "tagged" }))), /tagPatternList or tagPrefixList/);
  assert.match(bad(rule(1, older(1, tagged("*a*b*c*d*")))), /four wildcards/);
  assert.match(bad(rule(1, keep(0, tagged("a")))), /positive/);
  assert.match(bad(rule(1, keep(1, { ...tagged("a"), countUnit: "days" }))), /countUnit/);
  assert.match(bad(rule(1, older(1, tagged("a")), { type: "transition" })), /targetStorageClass/);
  assert.deepEqual(E.validate({ rules: [rule(1, older(1, tagged("a*")))] }), []);
});

test("mutable tag moves and leaves the old image untagged", () => {
  let s = E.pushTag({ tags: {}, digests: [] }, "v1", "sha256:aaa", false).state;
  s = E.pushTag(s, "v1", "sha256:bbb", false).state;
  assert.equal(s.tags.v1, "sha256:bbb");
  assert.deepEqual(E.untagged(s), ["sha256:aaa"]);
});

test("immutable repository rejects reusing a tag", () => {
  const s = E.pushTag({ tags: {}, digests: [] }, "v1", "sha256:aaa", true).state;
  const out = E.pushTag(s, "v1", "sha256:bbb", true);
  assert.equal(out.error, "ImageTagAlreadyExistsException");
  assert.equal(out.state.tags.v1, "sha256:aaa");
});
