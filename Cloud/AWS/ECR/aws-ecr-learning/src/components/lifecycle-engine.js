/* Pure logic shared by the simulators and the Node tests. No DOM here.
   Semantics follow "Lifecycle policy evaluation rules" in the Amazon ECR user guide. */
(function (root) {
  const COUNT_TYPES = ["imageCountMoreThan", "sinceImagePushed", "sinceImagePulled"];

  function wildcard(pattern, tag) {
    const source = pattern.split("*").map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*");
    return new RegExp("^" + source + "$").test(tag);
  }

  function matches(tags, sel) {
    if (sel.tagStatus === "any") return true;
    if (sel.tagStatus === "untagged") return tags.length === 0;
    if (sel.tagPrefixList) return sel.tagPrefixList.every((p) => tags.some((t) => t.startsWith(p)));
    return (sel.tagPatternList || []).every((p) => tags.some((t) => wildcard(p, t)));
  }

  function validate(policy) {
    const errors = [];
    const rules = policy.rules || [];
    if (rules.length > 50) errors.push("A policy can hold at most 50 rules.");
    const priorities = rules.map((r) => r.rulePriority);
    if (new Set(priorities).size !== priorities.length) errors.push("rulePriority values must be unique.");
    const seen = new Set();
    for (const r of rules) {
      const s = r.selection, at = `Rule ${r.rulePriority}: `;
      const lists = [s.tagPatternList, s.tagPrefixList].filter((l) => l && l.length);
      if (!Number.isInteger(r.rulePriority) || r.rulePriority < 1) errors.push(at + "rulePriority must be a positive integer.");
      if (s.tagStatus === "tagged" && lists.length !== 1) errors.push(at + "tagged needs exactly one of tagPatternList or tagPrefixList.");
      if (s.tagStatus !== "tagged" && lists.length) errors.push(at + "tag lists are only allowed when tagStatus is tagged.");
      if (s.tagStatus === "any" && r.rulePriority !== Math.max(...priorities)) errors.push(at + "a rule with tagStatus any must have the highest rulePriority number.");
      if ((s.tagPatternList || []).some((p) => p.split("*").length - 1 > 4)) errors.push(at + "a pattern allows at most four wildcards.");
      if (!COUNT_TYPES.includes(s.countType)) errors.push(at + "this simulator supports " + COUNT_TYPES.join(", ") + ".");
      if (!Number.isInteger(s.countNumber) || s.countNumber < 1) errors.push(at + "countNumber must be a positive integer.");
      const timed = s.countType !== "imageCountMoreThan";
      if (timed && s.countUnit !== "days") errors.push(at + 'countUnit "days" is required for ' + s.countType + ".");
      if (!timed && s.countUnit) errors.push(at + "countUnit is not allowed with imageCountMoreThan.");
      const a = r.action || {};
      if (!["expire", "transition"].includes(a.type)) errors.push(at + "action type must be expire or transition.");
      if (a.type === "transition" && a.targetStorageClass !== "archive") errors.push(at + "transition needs targetStorageClass archive.");
      if (s.tagStatus !== "any") {
        const key = a.type + "|" + s.tagStatus + "|" + [...(s.tagPatternList || s.tagPrefixList || [])].sort();
        if (seen.has(key)) errors.push(at + "another rule already selects the same tags.");
        seen.add(key);
      }
    }
    return errors;
  }

  function evaluate(images, policy) {
    const result = {};
    for (const i of images) result[i.id] = { outcome: "retained", rule: null, reason: "No rule matches its tags." };
    const rules = [...policy.rules].sort((a, b) => a.rulePriority - b.rulePriority);
    for (const r of rules) {
      const s = r.selection, n = s.countNumber;
      const selected = images
        .filter((i) => matches(i.tags, s))
        .sort((a, b) => a.pushed - b.pushed || (a.id < b.id ? -1 : 1));
      selected.forEach((image, index) => {
        if (result[image.id].rule !== null) return;
        let hit, why;
        if (s.countType === "imageCountMoreThan") {
          hit = index >= n;
          why = `it is number ${index + 1} from the newest and the rule keeps ${n}`;
        } else {
          const pulled = s.countType === "sinceImagePulled" && image.pulled != null;
          const age = pulled ? image.pulled : image.pushed;
          hit = age > n;
          why = `${pulled ? "last pulled" : "pushed"} ${age} days ago, limit ${n}`;
        }
        const outcome = !hit ? "retained" : r.action.type === "expire" ? "expired" : "archived";
        result[image.id] = { outcome, rule: r.rulePriority, reason: `Rule ${r.rulePriority} claims it: ${why}.` };
      });
    }
    return result;
  }

  function pushTag(state, tag, digest, immutable) {
    if (immutable && tag in state.tags) return { state, error: "ImageTagAlreadyExistsException" };
    const digests = state.digests.includes(digest) ? state.digests : [...state.digests, digest];
    return { state: { tags: { ...state.tags, [tag]: digest }, digests }, error: null };
  }

  const untagged = (state) => state.digests.filter((d) => !Object.values(state.tags).includes(d));

  const api = { matches, validate, evaluate, pushTag, untagged };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Engine = api;
})(typeof window !== "undefined" ? window : globalThis);
