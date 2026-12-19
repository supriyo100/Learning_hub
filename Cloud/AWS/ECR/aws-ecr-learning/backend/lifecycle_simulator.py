"""Offline model of ECR lifecycle policy evaluation. Never calls AWS.

Mirrors src/components/lifecycle-engine.ts; tests/test_parity.py keeps the two in step.
For a real repository use `aws ecr start-lifecycle-policy-preview`.
"""

import re

COUNT_TYPES = ("imageCountMoreThan", "sinceImagePushed", "sinceImagePulled")


def _wildcard(pattern: str, tag: str) -> bool:
    return re.fullmatch(".*".join(map(re.escape, pattern.split("*"))), tag) is not None


def matches(tags: list[str], selection: dict) -> bool:
    status = selection["tagStatus"]
    if status == "any":
        return True
    if status == "untagged":
        return not tags
    if prefixes := selection.get("tagPrefixList"):
        return all(any(t.startswith(p) for t in tags) for p in prefixes)
    return all(any(_wildcard(p, t) for t in tags) for p in selection.get("tagPatternList", []))


def validate(policy: dict) -> list[str]:
    errors: list[str] = []
    rules = policy.get("rules", [])
    priorities = [r.get("rulePriority") for r in rules]
    if len(rules) > 50:
        errors.append("A policy can hold at most 50 rules.")
    if len(set(priorities)) != len(priorities):
        errors.append("rulePriority values must be unique.")
    seen: set[tuple] = set()
    for rule in rules:
        sel, action = rule.get("selection", {}), rule.get("action", {})
        priority = rule.get("rulePriority")
        at = f"Rule {priority}: "
        status = sel.get("tagStatus")
        lists = [sel[k] for k in ("tagPatternList", "tagPrefixList") if sel.get(k)]
        if not isinstance(priority, int) or priority < 1:
            errors.append(at + "rulePriority must be a positive integer.")
        if status == "tagged" and len(lists) != 1:
            errors.append(at + "tagged needs exactly one of tagPatternList or tagPrefixList.")
        if status != "tagged" and lists:
            errors.append(at + "tag lists are only allowed when tagStatus is tagged.")
        if status == "any" and priority != max(p for p in priorities if isinstance(p, int)):
            errors.append(at + "a rule with tagStatus any must have the highest rulePriority.")
        if any(p.count("*") > 4 for p in sel.get("tagPatternList", [])):
            errors.append(at + "a pattern allows at most four wildcards.")
        count_type, number = sel.get("countType"), sel.get("countNumber")
        if count_type not in COUNT_TYPES:
            errors.append(at + "this simulator supports " + ", ".join(COUNT_TYPES) + ".")
        if not isinstance(number, int) or number < 1:
            errors.append(at + "countNumber must be a positive integer.")
        timed = count_type != "imageCountMoreThan"
        if timed and sel.get("countUnit") != "days":
            errors.append(at + f'countUnit "days" is required for {count_type}.')
        if not timed and sel.get("countUnit"):
            errors.append(at + "countUnit is not allowed with imageCountMoreThan.")
        if action.get("type") not in ("expire", "transition"):
            errors.append(at + "action type must be expire or transition.")
        if action.get("type") == "transition" and action.get("targetStorageClass") != "archive":
            errors.append(at + "transition needs targetStorageClass archive.")
        if status != "any":
            tags = sel.get("tagPatternList") or sel.get("tagPrefixList") or []
            key = (action.get("type"), status, *sorted(tags))
            if key in seen:
                errors.append(at + "another rule already selects the same tags.")
            seen.add(key)
    return errors


def evaluate(images: list[dict], policy: dict) -> dict[str, dict]:
    """Return {image id: {outcome, rule, reason}}. Ages are whole days before "now"."""
    result = {
        i["id"]: {"outcome": "retained", "rule": None, "reason": "No rule matches its tags."}
        for i in images
    }
    for rule in sorted(policy["rules"], key=lambda r: r["rulePriority"]):
        sel, priority = rule["selection"], rule["rulePriority"]
        number = sel["countNumber"]
        selected = sorted(
            (i for i in images if matches(i["tags"], sel)), key=lambda i: (i["pushed"], i["id"])
        )
        for index, image in enumerate(selected):
            if result[image["id"]]["rule"] is not None:
                continue
            if sel["countType"] == "imageCountMoreThan":
                hit = index >= number
                why = f"it is number {index + 1} from the newest and the rule keeps {number}"
            else:
                pulled = sel["countType"] == "sinceImagePulled" and image.get("pulled") is not None
                age = image["pulled"] if pulled else image["pushed"]
                hit = age > number
                why = f"{'last pulled' if pulled else 'pushed'} {age} days ago, limit {number}"
            action = "expired" if rule["action"]["type"] == "expire" else "archived"
            result[image["id"]] = {
                "outcome": action if hit else "retained",
                "rule": priority,
                "reason": f"Rule {priority} claims it: {why}.",
            }
    return result
