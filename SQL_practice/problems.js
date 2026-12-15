/* Seed data + problem set for the SQL practice page.
   Dialect: SQLite (sql.js). "Today" in this dataset is 2026-06-30. */

const TODAY = "2026-06-30";

function makeRng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

function buildSeedSQL() {
  const r = makeRng(2026);
  const day = (o) => new Date(Date.UTC(2026, 0, 1) + o * 864e5).toISOString().slice(0, 10);
  const pad = (n) => String(n).padStart(2, "0");
  const q = (v) => (v === null ? "NULL" : typeof v === "number" ? String(v) : "'" + v + "'");
  const sig = (z) => 1 / (1 + Math.exp(-z));
  const logit = (p) => Math.log(p / (1 - p));
  const r5 = (x) => Math.round(x * 1e5) / 1e5;

  const countries = ["US", "US", "US", "IN", "IN", "DE", "BR", "UK"];
  const users = [];
  for (let i = 1; i <= 120; i++) {
    users.push({
      id: i,
      off: Math.floor(r() * 151),
      country: countries[Math.floor(r() * countries.length)],
      plan: r() < 0.3 ? "pro" : "free",
      act: 0.15 + r() * 0.85,
    });
  }

  const types = [["login", 0.40], ["view", 0.30], ["add_to_cart", 0.12], ["purchase", 0.13], ["support_ticket", 0.05]];
  const pickType = () => { const x = r(); let c = 0; for (const [t, p] of types) { c += p; if (x < c) return t; } return "login"; };

  const events = [];
  let eid = 1;
  for (const u of users) {
    const span = 180 - u.off;
    const n = 2 + Math.floor(u.act * u.act * 40 * (span / 180 + 0.3));
    for (let k = 0; k < n; k++) {
      const off = u.off + Math.floor(r() * (span + 1));
      const type = pickType();
      const ts = `${day(off)} ${pad(Math.floor(r() * 24))}:${pad(Math.floor(r() * 60))}:${pad(Math.floor(r() * 60))}`;
      const amount = type === "purchase" ? Math.round((8 + Math.pow(r(), 3) * 400) * 100) / 100 : null;
      events.push({ id: eid++, uid: u.id, ts, type, amount, off });
    }
  }
  // three big outlier purchases
  [[7, 1850.0], [33, 2140.5], [90, 1675.25]].forEach(([uid, amt]) => {
    const u = users[uid - 1];
    const off = Math.min(179, u.off + 5);
    events.push({ id: eid++, uid, ts: `${day(off)} 12:00:00`, type: "purchase", amount: amt, off });
  });
  // logging bug: 12 rows written twice
  for (let k = 0; k < 12; k++) {
    const src = events[Math.floor(r() * events.length)];
    events.push({ ...src, id: eid++ });
  }

  // labels + predictions
  const labels = [], preds = [];
  for (const u of users) {
    const recent = events.filter((e) => e.uid === u.id && e.off >= 150).length;
    const pc = 0.12 + 0.6 * Math.exp(-recent * 0.7);
    labels.push([u.id, r() < pc ? 1 : 0, TODAY]);
    const z = logit(pc);
    preds.push([u.id, "v1", "2026-06-01", r5(sig(z * 0.6 + (r() - 0.5) * 3))]);
    preds.push([u.id, "v2", "2026-06-01", r5(sig(z + (r() - 0.5) * 1.2))]);
    preds.push([u.id, "v2", "2026-06-15", r5(sig(z + (r() - 0.5) * 1.2))]);
  }

  // A/B assignment
  const ab = users.map((u) => [u.id, r() < 0.5 ? "treatment" : "control", day(Math.min(u.off + 5, 160))]);

  // feature snapshots
  const feats = [];
  for (const [snap, off, pNullS] of [["2026-05-01", 120, 0.05], ["2026-06-01", 151, 0.22]]) {
    for (const u of users) {
      if (u.off >= off) continue;
      const mine = events.filter((e) => e.uid === u.id);
      const sessions = mine.filter((e) => e.type === "login" && e.off > off - 7 && e.off <= off).length;
      const spend = mine.filter((e) => e.type === "purchase" && e.off > off - 30 && e.off <= off).reduce((a, e) => a + e.amount, 0);
      feats.push([u.id, snap, r() < pNullS ? null : sessions, r() < 0.05 ? null : Math.round(spend * 100) / 100]);
    }
  }

  const employees = [
    [1, "Asha", "Data Science", 150000, null, "2019-03-11"],
    [2, "Ben", "Data Science", 120000, 1, "2020-07-01"],
    [3, "Chen", "Data Science", 120000, 1, "2021-01-15"],
    [4, "Dara", "ML Platform", 140000, null, "2018-09-09"],
    [5, "Eli", "ML Platform", 110000, 4, "2022-02-20"],
    [6, "Fay", "ML Platform", 95000, 4, "2023-05-02"],
    [7, "Gus", "Analytics", 90000, 10, "2021-11-30"],
    [8, "Hana", "Analytics", 85000, 10, "2024-01-08"],
    [9, "Ivo", "Analytics", 85000, 10, "2026-06-12"],
    [10, "Jun", "Analytics", 130000, null, "2017-04-25"],
    [11, "Kai", "Data Science", 105000, 1, "2026-06-20"],
    [12, "Lia", "ML Platform", 100000, 4, "2024-08-19"],
    [13, "Moe", "Data Science", 125000, 2, "2025-03-03"],
    [14, "Nia", "Analytics", 70000, 7, "2026-06-25"],
  ];

  const ins = (table, rows) => {
    let out = "";
    for (let i = 0; i < rows.length; i += 200) {
      out += `INSERT INTO ${table} VALUES ` + rows.slice(i, i + 200).map((row) => "(" + row.map(q).join(",") + ")").join(",") + ";\n";
    }
    return out;
  };

  return `
CREATE TABLE users (user_id INTEGER PRIMARY KEY, signup_date TEXT, country TEXT, plan TEXT);
CREATE TABLE events (event_id INTEGER PRIMARY KEY, user_id INTEGER, event_ts TEXT, event_type TEXT, amount REAL);
CREATE TABLE labels (user_id INTEGER PRIMARY KEY, churned INTEGER, labeled_at TEXT);
CREATE TABLE predictions (user_id INTEGER, model_version TEXT, scored_at TEXT, score REAL);
CREATE TABLE ab_assignments (user_id INTEGER PRIMARY KEY, variant TEXT, assigned_at TEXT);
CREATE TABLE features (user_id INTEGER, snapshot_date TEXT, sessions_7d INTEGER, spend_30d REAL);
CREATE TABLE employees (emp_id INTEGER PRIMARY KEY, name TEXT, dept TEXT, salary INTEGER, manager_id INTEGER, hire_date TEXT);
` +
    ins("users", users.map((u) => [u.id, day(u.off), u.country, u.plan])) +
    ins("events", events.map((e) => [e.id, e.uid, e.ts, e.type, e.amount])) +
    ins("labels", labels) +
    ins("predictions", preds) +
    ins("ab_assignments", ab) +
    ins("features", feats) +
    ins("employees", employees);
}

const TABLE_NOTES = {
  users: "One row per user. signup_date is TEXT 'YYYY-MM-DD'.",
  events: "Raw product event log. amount is only set for purchases. A logging bug wrote some rows twice.",
  labels: "Ground truth: churned = 1 if the user churned. Observed at labeled_at.",
  predictions: "Model scores (probability of churn). v2 was re-scored on 2026-06-15.",
  ab_assignments: "Which variant each user saw, and when.",
  features: "Feature-store snapshots. NULL means the value was missing at that snapshot.",
  employees: "Small HR table for the classic interview questions. manager_id is NULL for top managers.",
};

/* Each problem: tier, title, src (where the idea comes from), prompt, tables, hint, solution, ordered, concept */
const PROBLEMS = [
  /* ---------------- Foundations ---------------- */
  {
    id: "country-having", tier: "Foundations", title: "Countries with enough users",
    src: "WHERE vs HAVING",
    prompt: "Which countries have more than 15 users? Return <code>country</code> and <code>n_users</code>, most users first, ties broken by country A–Z.",
    tables: ["users"], ordered: true,
    hint: "You can't filter on COUNT(*) in WHERE. Aggregates are filtered after grouping.",
    solution: `SELECT country, COUNT(*) AS n_users
FROM users
GROUP BY country
HAVING COUNT(*) > 15
ORDER BY n_users DESC, country;`,
    concept: "WHERE filters rows before grouping; HAVING filters groups after aggregation. Logical order: FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT. In ML work this is how you drop thin segments before computing rates that would be noise.",
  },
  {
    id: "find-dupes", tier: "Foundations", title: "Find the double-written events",
    src: "Find duplicate records",
    prompt: "Some events were logged twice. Return every <code>(user_id, event_ts, event_type)</code> that appears more than once, plus <code>copies</code> (how many rows share it).",
    tables: ["events"], ordered: false,
    hint: "Group by all three columns that define 'the same event', then keep groups bigger than 1.",
    solution: `SELECT user_id, event_ts, event_type, COUNT(*) AS copies
FROM events
GROUP BY user_id, event_ts, event_type
HAVING COUNT(*) > 1;`,
    concept: "Duplicates silently inflate counts and leak the same example into both train and test. Always define the natural key of a row before you aggregate it.",
  },
  {
    id: "second-highest", tier: "Foundations", title: "Second-highest salary",
    src: "Most-asked: second / Nth highest",
    prompt: "Return the second-highest <em>distinct</em> salary in <code>employees</code> as a single column named <code>second_highest</code>.",
    tables: ["employees"], ordered: false,
    hint: "Two people earn 120000, so skip duplicates. Try MAX of everything below the overall MAX.",
    solution: `SELECT MAX(salary) AS second_highest
FROM employees
WHERE salary < (SELECT MAX(salary) FROM employees);`,
    concept: "Three common routes: subquery with MAX, LIMIT 1 OFFSET 1 over DISTINCT, or DENSE_RANK() = 2. DENSE_RANK generalises to 'Nth' and is the one interviewers want you to reach for.",
  },
  {
    id: "earns-more-than-boss", tier: "Foundations", title: "Earns more than their manager",
    src: "Self join",
    prompt: "List the <code>name</code> of every employee who earns more than their own manager.",
    tables: ["employees"], ordered: false,
    hint: "Join employees to itself: one copy plays the employee, the other plays the manager.",
    solution: `SELECT e.name
FROM employees e
JOIN employees m ON e.manager_id = m.emp_id
WHERE e.salary > m.salary;`,
    concept: "A self join treats one table as two roles via aliases. Same pattern finds 'user and their referrer' or 'event and the previous event' when you can't use window functions.",
  },
  {
    id: "new-hires", tier: "Foundations", title: "Hired in the last 30 days",
    src: "Date filtering",
    prompt: "Today is <code>2026-06-30</code>. Return <code>name</code> and <code>hire_date</code> for everyone hired in the last 30 days (on or after 2026-05-31), oldest hire first. Don't use <code>now</code>.",
    tables: ["employees"], ordered: true,
    hint: "date('2026-06-30', '-30 days') does the arithmetic for you in SQLite.",
    solution: `SELECT name, hire_date
FROM employees
WHERE hire_date >= date('2026-06-30', '-30 days')
ORDER BY hire_date;`,
    concept: "Never hard-code 'now' in a training query: it makes the dataset change every time you run it. Pin an as-of date so results are reproducible.",
  },
  {
    id: "never-purchased", tier: "Foundations", title: "Users who never bought anything",
    src: "Anti-join · NOT EXISTS",
    prompt: "Return the <code>user_id</code> of every user with no <code>purchase</code> event at all.",
    tables: ["users", "events"], ordered: false,
    hint: "LEFT JOIN and keep rows where the right side is NULL, or use NOT EXISTS. Avoid NOT IN if the subquery can contain NULLs.",
    solution: `SELECT u.user_id
FROM users u
WHERE NOT EXISTS (
  SELECT 1 FROM events e
  WHERE e.user_id = u.user_id AND e.event_type = 'purchase'
);`,
    concept: "Anti-joins define negative cohorts ('never converted'). NOT IN returns nothing if the subquery has a single NULL, which is a classic trap; NOT EXISTS is safe.",
  },
  {
    id: "repeat-buyers", tier: "Foundations", title: "Repeat buyers, de-duplicated",
    src: "Customers with more than N orders",
    prompt: "Return <code>user_id</code> and <code>n_purchases</code> for users with more than 3 purchases. A purchase duplicated by the logging bug counts once (treat the same <code>event_ts</code> as the same purchase).",
    tables: ["events"], ordered: false,
    hint: "COUNT(DISTINCT event_ts) after filtering to purchases.",
    solution: `SELECT user_id, COUNT(DISTINCT event_ts) AS n_purchases
FROM events
WHERE event_type = 'purchase'
GROUP BY user_id
HAVING COUNT(DISTINCT event_ts) > 3;`,
    concept: "COUNT(*) counts rows, COUNT(col) skips NULLs, COUNT(DISTINCT col) counts unique values. Picking the wrong one is the most common source of 'my feature is inflated' bugs.",
  },
  {
    id: "null-handling", tier: "Foundations", title: "Missing values change the mean",
    src: "NULL vs zero vs blank",
    prompt: "On snapshot <code>2026-06-01</code> of <code>features</code>, return three numbers: <code>avg_ignore_null</code> (AVG of sessions_7d), <code>avg_null_as_zero</code> (treat NULL as 0), and <code>null_rate</code> (share of rows where sessions_7d is NULL).",
    tables: ["features"], ordered: false,
    hint: "AVG skips NULLs. COALESCE(x, 0) swaps them for 0. A boolean expression like (x IS NULL) is 1 or 0, so AVG of it is the rate.",
    solution: `SELECT AVG(sessions_7d)               AS avg_ignore_null,
       AVG(COALESCE(sessions_7d, 0))  AS avg_null_as_zero,
       AVG(sessions_7d IS NULL)       AS null_rate
FROM features
WHERE snapshot_date = '2026-06-01';`,
    concept: "NULL is unknown, not zero and not empty string. Aggregates ignore it, comparisons with = never match it. Whether you impute 0, the median, or leave it missing is a modelling decision: make it explicit in SQL.",
  },
  {
    id: "intersect-users", tier: "Foundations", title: "Bought and complained",
    src: "UNION, INTERSECT, EXCEPT",
    prompt: "Return the <code>user_id</code> of users who have at least one <code>purchase</code> <strong>and</strong> at least one <code>support_ticket</code>. Each user once.",
    tables: ["events"], ordered: false,
    hint: "Two SELECTs glued with INTERSECT. INTERSECT also removes duplicates.",
    solution: `SELECT user_id FROM events WHERE event_type = 'purchase'
INTERSECT
SELECT user_id FROM events WHERE event_type = 'support_ticket';`,
    concept: "UNION removes duplicates, UNION ALL keeps them (and is faster). INTERSECT keeps common rows, EXCEPT keeps rows only in the first set. Column count and types must line up.",
  },
  {
    id: "case-segments", tier: "Foundations", title: "Spend segments",
    src: "CASE · LEFT JOIN with filter",
    prompt: "Bucket every user by lifetime purchase spend: <code>none</code> (0), <code>low</code> (under 50), <code>mid</code> (50 to 200 inclusive), <code>high</code> (over 200). Return <code>segment</code> and <code>n_users</code>. Use the events as they are, no de-duplication.",
    tables: ["users", "events"], ordered: false,
    hint: "LEFT JOIN so users with no purchases survive, and put the purchase filter in the ON clause, not WHERE.",
    solution: `WITH s AS (
  SELECT u.user_id, COALESCE(SUM(e.amount), 0) AS spend
  FROM users u
  LEFT JOIN events e
    ON e.user_id = u.user_id AND e.event_type = 'purchase'
  GROUP BY u.user_id
)
SELECT CASE WHEN spend = 0   THEN 'none'
            WHEN spend < 50  THEN 'low'
            WHEN spend <= 200 THEN 'mid'
            ELSE 'high' END AS segment,
       COUNT(*) AS n_users
FROM s
GROUP BY segment;`,
    concept: "A filter on the right table in WHERE turns a LEFT JOIN back into an INNER JOIN. Put it in ON to keep unmatched users. CASE is how you build binned or flag features directly in the query.",
  },

  /* ---------------- Window functions ---------------- */
  {
    id: "top2-per-country", tier: "Window functions", title: "Top 2 spenders per country",
    src: "Top N per group · ROW_NUMBER",
    prompt: "For each country, return the two users with the highest total purchase amount. Columns: <code>country</code>, <code>user_id</code>, <code>total_spend</code> (rounded to 2 decimals). Include every purchase row as-is.",
    tables: ["users", "events"], ordered: false,
    hint: "Aggregate first in a CTE, then number rows with ROW_NUMBER() OVER (PARTITION BY country ORDER BY total_spend DESC) and keep rn <= 2.",
    solution: `WITH t AS (
  SELECT u.country, u.user_id, ROUND(SUM(e.amount), 2) AS total_spend
  FROM users u
  JOIN events e ON e.user_id = u.user_id
  WHERE e.event_type = 'purchase'
  GROUP BY u.country, u.user_id
), r AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY country ORDER BY total_spend DESC) AS rn
  FROM t
)
SELECT country, user_id, total_spend FROM r WHERE rn <= 2;`,
    concept: "ROW_NUMBER gives 1,2,3,4 with no ties. RANK gives 1,2,2,4 (gaps). DENSE_RANK gives 1,2,2,3 (no gaps). Window results can't be filtered in the same SELECT, so wrap them in a CTE or subquery.",
  },
  {
    id: "dedupe-ids", tier: "Window functions", title: "Which duplicate rows to delete",
    src: "Delete duplicate rows",
    prompt: "For every duplicated <code>(user_id, event_ts, event_type)</code>, keep the row with the lowest <code>event_id</code>. Return the <code>event_id</code>s that should be deleted.",
    tables: ["events"], ordered: false,
    hint: "Number the rows inside each duplicate group, ordered by event_id. Everything past number 1 is a copy.",
    solution: `SELECT event_id
FROM (
  SELECT event_id,
         ROW_NUMBER() OVER (
           PARTITION BY user_id, event_ts, event_type
           ORDER BY event_id) AS rn
  FROM events
)
WHERE rn > 1;`,
    concept: "Write the SELECT that finds the rows first, then wrap it in DELETE ... WHERE event_id IN (...). Never write the DELETE blind. DELETE is logged and can be rolled back; TRUNCATE empties the table; DROP removes the table itself.",
  },
  {
    id: "moving-avg", tier: "Window functions", title: "7-day moving average of revenue",
    src: "Window frames",
    prompt: "Compute daily purchase revenue and its moving average over the current day plus the 6 previous days that have sales. Columns: <code>day</code> (YYYY-MM-DD), <code>revenue</code> and <code>ma7</code>, both rounded to 2 decimals, ordered by day.",
    tables: ["events"], ordered: true,
    hint: "Group by substr(event_ts, 1, 10) first. Then AVG(revenue) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW).",
    solution: `WITH d AS (
  SELECT substr(event_ts, 1, 10) AS day, SUM(amount) AS revenue
  FROM events
  WHERE event_type = 'purchase'
  GROUP BY 1
)
SELECT day,
       ROUND(revenue, 2) AS revenue,
       ROUND(AVG(revenue) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW), 2) AS ma7
FROM d
ORDER BY day;`,
    concept: "ROWS counts physical rows; RANGE counts by value. Rolling features (7-day sessions, 30-day spend) are windows with a frame, and the frame must end at the prediction time or you leak the future.",
  },
  {
    id: "mom-signups", tier: "Window functions", title: "Month-over-month signup growth",
    src: "LAG",
    prompt: "Count signups per month (<code>YYYY-MM</code>). Return <code>month</code>, <code>signups</code>, <code>prev</code> (previous month's signups) and <code>pct_change</code> (rounded to 1 decimal, NULL for the first month). Ordered by month.",
    tables: ["users"], ordered: true,
    hint: "Aggregate to one row per month, then LAG(signups) OVER (ORDER BY month).",
    solution: `WITH m AS (
  SELECT substr(signup_date, 1, 7) AS month, COUNT(*) AS signups
  FROM users GROUP BY 1
)
SELECT month, signups,
       LAG(signups) OVER (ORDER BY month) AS prev,
       ROUND(100.0 * (signups - LAG(signups) OVER (ORDER BY month))
             / LAG(signups) OVER (ORDER BY month), 1) AS pct_change
FROM m
ORDER BY month;`,
    concept: "LAG/LEAD read a neighbouring row without a self join. Lag features, deltas and 'change since last period' columns all come from here.",
  },
  {
    id: "purchase-gaps", tier: "Window functions", title: "Slowest repeat buyers",
    src: "LAG with PARTITION BY",
    prompt: "For users with at least two purchases, find the average number of days between consecutive purchases. Return the 5 users with the longest average gap: <code>user_id</code>, <code>avg_gap_days</code> (2 decimals). Ties go to the lower user_id.",
    tables: ["events"], ordered: true,
    hint: "julianday(a) - julianday(b) gives days. Use LAG(event_ts) OVER (PARTITION BY user_id ORDER BY event_ts), then average per user.",
    solution: `SELECT user_id, ROUND(AVG(gap), 2) AS avg_gap_days
FROM (
  SELECT user_id,
         julianday(event_ts) - julianday(LAG(event_ts) OVER (PARTITION BY user_id ORDER BY event_ts)) AS gap
  FROM events
  WHERE event_type = 'purchase'
)
WHERE gap IS NOT NULL
GROUP BY user_id
ORDER BY avg_gap_days DESC, user_id
LIMIT 5;`,
    concept: "PARTITION BY restarts the window per user, so LAG never reaches into someone else's history. Inter-event time is a standard recency / cadence feature.",
  },
  {
    id: "week1-retention", tier: "Window functions", title: "Week-1 retention by signup month",
    src: "Cohort analysis",
    prompt: "A user is <em>retained</em> if they have any event between 7 and 13 days after their signup date (inclusive). For each signup month return <code>cohort</code> (YYYY-MM), <code>users</code> and <code>w1_retention</code> (share retained, 3 decimals). Ordered by cohort.",
    tables: ["users", "events"], ordered: true,
    hint: "A correlated EXISTS per user gives a 0/1 flag. AVG of that flag per cohort is the retention rate.",
    solution: `SELECT substr(u.signup_date, 1, 7) AS cohort,
       COUNT(*) AS users,
       ROUND(AVG(EXISTS (
         SELECT 1 FROM events e
         WHERE e.user_id = u.user_id
           AND date(e.event_ts) BETWEEN date(u.signup_date, '+7 days')
                                    AND date(u.signup_date, '+13 days')
       )), 3) AS w1_retention
FROM users u
GROUP BY cohort
ORDER BY cohort;`,
    concept: "A correlated subquery re-runs for each outer row; a non-correlated one runs once. Retention is the base metric for churn models, so you will be asked to build it from raw events.",
  },
  {
    id: "median-purchase", tier: "Window functions", title: "Median purchase amount",
    src: "Median without a MEDIAN()",
    prompt: "SQLite has no MEDIAN. Return the median purchase <code>amount</code> across all purchase events as a single column <code>median_amount</code>. With an even count, average the two middle values.",
    tables: ["events"], ordered: false,
    hint: "ROW_NUMBER() OVER (ORDER BY amount) and COUNT(*) OVER (). The middle rows are (n+1)/2 and (n+2)/2 using integer division.",
    solution: `WITH r AS (
  SELECT amount,
         ROW_NUMBER() OVER (ORDER BY amount) AS rn,
         COUNT(*) OVER () AS n
  FROM events
  WHERE event_type = 'purchase'
)
SELECT AVG(amount) AS median_amount
FROM r
WHERE rn IN ((n + 1) / 2, (n + 2) / 2);`,
    concept: "Mean is dragged by outliers, median isn't. Postgres and BigQuery have PERCENTILE_CONT / APPROX_QUANTILES; where they don't exist, row-number arithmetic does the job.",
  },
  {
    id: "time-to-first-purchase", tier: "Window functions", title: "Days from signup to first purchase",
    src: "MIN per group · date math",
    prompt: "Among users who ever purchased, what is the average number of days between <code>signup_date</code> and the date of their first purchase? Return one column <code>avg_days_to_first</code> rounded to 2 decimals.",
    tables: ["users", "events"], ordered: false,
    hint: "MIN(event_ts) per user in a CTE, then julianday(date(first_ts)) - julianday(signup_date).",
    solution: `WITH f AS (
  SELECT user_id, MIN(event_ts) AS first_ts
  FROM events
  WHERE event_type = 'purchase'
  GROUP BY user_id
)
SELECT ROUND(AVG(julianday(date(f.first_ts)) - julianday(u.signup_date)), 2) AS avg_days_to_first
FROM f
JOIN users u USING (user_id);`,
    concept: "Time-to-event is the target for survival-style problems and a strong activation feature. Aggregate to one row per user before you join, or the join multiplies rows.",
  },

  /* ---------------- ML workflows ---------------- */
  {
    id: "train-test-split", tier: "ML workflows", title: "Deterministic train/test split",
    src: "Data-science favourite",
    prompt: "Put users with <code>user_id % 5 = 0</code> in <code>test</code> and everyone else in <code>train</code>. Join <code>labels</code> and return <code>split</code>, <code>n_users</code> and <code>churn_rate</code> (3 decimals) for each split.",
    tables: ["users", "labels"], ordered: false,
    hint: "CASE WHEN user_id % 5 = 0 THEN 'test' ELSE 'train' END, then GROUP BY that expression.",
    solution: `SELECT CASE WHEN u.user_id % 5 = 0 THEN 'test' ELSE 'train' END AS split,
       COUNT(*) AS n_users,
       ROUND(AVG(l.churned), 3) AS churn_rate
FROM users u
JOIN labels l USING (user_id)
GROUP BY split;`,
    concept: "Split on a stable key (a hash or modulo of the entity id), never on RANDOM(): a random split changes every run and a user's rows can land on both sides. Check the label rate matches across splits.",
  },
  {
    id: "class-balance", tier: "ML workflows", title: "How imbalanced is the target?",
    src: "Class imbalance",
    prompt: "From <code>labels</code> return <code>positives</code>, <code>negatives</code> and <code>neg_per_pos</code> (negatives divided by positives, 2 decimals).",
    tables: ["labels"], ordered: false,
    hint: "SUM(churned) counts positives. Multiply by 1.0 before dividing or integer division will round it down.",
    solution: `SELECT SUM(churned)     AS positives,
       SUM(1 - churned) AS negatives,
       ROUND(1.0 * SUM(1 - churned) / SUM(churned), 2) AS neg_per_pos
FROM labels;`,
    concept: "The ratio tells you whether accuracy is meaningless and whether you need class weights or resampling. Integer division in SQL silently floors: 7/2 is 3.",
  },
  {
    id: "point-in-time", tier: "ML workflows", title: "Point-in-time features (no leakage)",
    src: "Feature leakage",
    prompt: "We train as of <code>2026-06-01</code>. For every user, return <code>user_id</code>, <code>purchases_before</code> (purchase events strictly before 2026-06-01) and <code>spend_before</code> (their sum, 2 decimals). Users with none get 0. Ordered by user_id.",
    tables: ["users", "events"], ordered: true,
    hint: "LEFT JOIN with the time filter in the ON clause, then COALESCE the sum. Events on or after the cutoff must not be visible.",
    solution: `SELECT u.user_id,
       COUNT(e.event_id) AS purchases_before,
       ROUND(COALESCE(SUM(e.amount), 0), 2) AS spend_before
FROM users u
LEFT JOIN events e
  ON e.user_id = u.user_id
 AND e.event_type = 'purchase'
 AND e.event_ts < '2026-06-01'
GROUP BY u.user_id
ORDER BY u.user_id;`,
    concept: "Leakage is the #1 reason a model looks great offline and fails in production. Every feature must be computed only from data available at prediction time. This 'as-of join' is the core of a feature store.",
  },
  {
    id: "confusion-matrix", tier: "ML workflows", title: "Confusion matrix at 0.5",
    src: "Model evaluation",
    prompt: "Use model <code>v2</code> and each user's <em>latest</em> score (by <code>scored_at</code>). Predict churn when score ≥ 0.5. Return one row: <code>tp</code>, <code>fp</code>, <code>fn</code>, <code>tn</code> against <code>labels.churned</code>.",
    tables: ["predictions", "labels"], ordered: false,
    hint: "Pick the latest row per user with ROW_NUMBER() ... ORDER BY scored_at DESC, join labels, then SUM of boolean expressions.",
    solution: `WITH latest AS (
  SELECT user_id, score
  FROM (
    SELECT user_id, score,
           ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY scored_at DESC) AS rn
    FROM predictions
    WHERE model_version = 'v2'
  )
  WHERE rn = 1
)
SELECT SUM(score >= 0.5 AND churned = 1) AS tp,
       SUM(score >= 0.5 AND churned = 0) AS fp,
       SUM(score <  0.5 AND churned = 1) AS fn,
       SUM(score <  0.5 AND churned = 0) AS tn
FROM latest
JOIN labels USING (user_id);`,
    concept: "From these four numbers you get precision = tp/(tp+fp), recall = tp/(tp+fn). Forgetting to take only the latest score per user double-counts users who were re-scored.",
  },
  {
    id: "precision-at-k", tier: "ML workflows", title: "Precision and recall at 20",
    src: "Capacity-constrained ranking",
    prompt: "The retention team can call 20 users. Take the 20 highest latest <code>v2</code> scores (ties by user_id). Return <code>precision_at_20</code> (share of them who churned, 3 decimals) and <code>recall_at_20</code> (their churners divided by all churners, 3 decimals).",
    tables: ["predictions", "labels"], ordered: false,
    hint: "Latest score per user, ORDER BY score DESC, user_id LIMIT 20 in a CTE. Recall's denominator comes from the whole labels table.",
    solution: `WITH latest AS (
  SELECT user_id, score
  FROM (
    SELECT user_id, score,
           ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY scored_at DESC) AS rn
    FROM predictions WHERE model_version = 'v2'
  ) WHERE rn = 1
), top AS (
  SELECT l.user_id, lb.churned
  FROM latest l JOIN labels lb USING (user_id)
  ORDER BY l.score DESC, l.user_id
  LIMIT 20
)
SELECT ROUND(AVG(churned), 3) AS precision_at_20,
       ROUND(1.0 * SUM(churned) / (SELECT SUM(churned) FROM labels), 3) AS recall_at_20
FROM top;`,
    concept: "When an action has a fixed budget, precision@k and recall@k matter more than AUC. This is the same framing as the capacity fraction in your readmission project.",
  },
  {
    id: "decile-lift", tier: "ML workflows", title: "Lift in the top decile, v1 vs v2",
    src: "NTILE · model comparison",
    prompt: "For each <code>model_version</code>, using each user's latest score, split users into 10 equal groups by score (highest = decile 1; break ties by user_id). Return <code>model_version</code>, <code>top_decile_rate</code> (churn rate in decile 1), <code>base_rate</code> (overall churn rate), <code>lift</code> (top ÷ base). Round rates to 3 decimals and lift to 2. Order by model_version.",
    tables: ["predictions", "labels"], ordered: true,
    hint: "NTILE(10) OVER (PARTITION BY model_version ORDER BY score DESC, user_id). Use AVG(CASE WHEN decile = 1 THEN churned END) for the top-decile rate.",
    solution: `WITH latest AS (
  SELECT model_version, user_id, score
  FROM (
    SELECT model_version, user_id, score,
           ROW_NUMBER() OVER (PARTITION BY model_version, user_id ORDER BY scored_at DESC) AS rn
    FROM predictions
  ) WHERE rn = 1
), b AS (
  SELECT p.model_version, l.churned,
         NTILE(10) OVER (PARTITION BY p.model_version ORDER BY p.score DESC, p.user_id) AS decile
  FROM latest p JOIN labels l USING (user_id)
)
SELECT model_version,
       ROUND(AVG(CASE WHEN decile = 1 THEN churned END), 3) AS top_decile_rate,
       ROUND(AVG(churned), 3) AS base_rate,
       ROUND(AVG(CASE WHEN decile = 1 THEN churned END) / AVG(churned), 2) AS lift
FROM b
GROUP BY model_version
ORDER BY model_version;`,
    concept: "Lift answers 'how much better than random is the top slice?'. NTILE builds the buckets; AVG(CASE WHEN ...) is conditional aggregation, the SQL way to pivot rows into columns.",
  },
  {
    id: "ab-conversion", tier: "ML workflows", title: "A/B test conversion rates",
    src: "Experimentation",
    prompt: "A user <em>converts</em> if they have a purchase on or after their <code>assigned_at</code> date. For each <code>variant</code> return <code>users</code>, <code>converted</code> and <code>conv_rate</code> (3 decimals). Ordered by variant.",
    tables: ["ab_assignments", "events"], ordered: true,
    hint: "EXISTS per assignment row gives a 0/1 flag. Compare date(event_ts) with assigned_at.",
    solution: `SELECT variant,
       COUNT(*) AS users,
       SUM(c) AS converted,
       ROUND(1.0 * SUM(c) / COUNT(*), 3) AS conv_rate
FROM (
  SELECT a.variant,
         EXISTS (
           SELECT 1 FROM events e
           WHERE e.user_id = a.user_id
             AND e.event_type = 'purchase'
             AND date(e.event_ts) >= a.assigned_at
         ) AS c
  FROM ab_assignments a
)
GROUP BY variant
ORDER BY variant;`,
    concept: "Only count outcomes after assignment, otherwise you measure pre-existing behaviour. Check the group sizes before the rates: a lopsided split (sample ratio mismatch) invalidates the test.",
  },
  {
    id: "outliers", tier: "ML workflows", title: "Outlier purchases (z-score)",
    src: "Data quality",
    prompt: "Flag purchases whose z-score is above 2.5 or below −2.5 using the population mean and standard deviation of all purchase amounts. Return <code>event_id</code> and <code>amount</code>, biggest first (ties by event_id). SQLite has no SQRT here, so compare squares.",
    tables: ["events"], ordered: true,
    hint: "variance = AVG(x*x) − AVG(x)^2. |z| > 2.5 is the same as (x − mean)^2 > 6.25 * variance.",
    solution: `WITH p AS (
  SELECT event_id, amount FROM events WHERE event_type = 'purchase'
), s AS (
  SELECT AVG(amount) AS m,
         AVG(amount * amount) - AVG(amount) * AVG(amount) AS v
  FROM p
)
SELECT event_id, amount
FROM p, s
WHERE (amount - m) * (amount - m) > 6.25 * v
ORDER BY amount DESC, event_id;`,
    concept: "Compute the statistics once in a CTE and cross join them, rather than repeating subqueries. Whether you drop, cap or keep outliers depends on the model, but you can't decide until you can list them.",
  },
  {
    id: "feature-drift", tier: "ML workflows", title: "Did the feature store drift?",
    src: "Monitoring",
    prompt: "Compare the two snapshots in <code>features</code>. For each <code>snapshot_date</code> return <code>n</code> (rows), <code>avg_spend</code> (mean spend_30d, 2 decimals) and <code>sessions_null_rate</code> (share of NULL sessions_7d, 3 decimals). Ordered by date.",
    tables: ["features"], ordered: true,
    hint: "GROUP BY snapshot_date. AVG(sessions_7d IS NULL) is the null rate.",
    solution: `SELECT snapshot_date,
       COUNT(*) AS n,
       ROUND(AVG(spend_30d), 2) AS avg_spend,
       ROUND(AVG(sessions_7d IS NULL), 3) AS sessions_null_rate
FROM features
GROUP BY snapshot_date
ORDER BY snapshot_date;`,
    concept: "A jump in null rate usually means an upstream pipeline broke, not that users changed. Cheap SQL monitors on null rate, row count and mean catch most data drift before a model quality alert does.",
  },
];

if (typeof module !== "undefined") module.exports = { buildSeedSQL, PROBLEMS, TABLE_NOTES, TODAY };
