const initSqlJs = require('./sql-asm.js');
const { buildSeedSQL, PROBLEMS } = require('./problems.js');
initSqlJs().then(SQL => {
  const db = new SQL.Database();
  db.run(buildSeedSQL());
  for (const t of ['users','events','labels','predictions','ab_assignments','features','employees'])
    console.log(t, db.exec(`select count(*) from ${t}`)[0].values[0][0]);
  for (const p of PROBLEMS) {
    try {
      const r = db.exec(p.solution);
      const last = r[r.length-1];
      console.log(`\n[${p.id}] rows=${last?last.values.length:0} cols=${last?last.columns.join(','):''}`);
      if (last) console.log(JSON.stringify(last.values.slice(0,3)));
    } catch(e) { console.log(`\n[${p.id}] ERROR ${e.message}`); }
  }
});
