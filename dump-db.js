const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');

const db = new DatabaseSync('library.db');
const tables = db.prepare("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();

let dump = '';
for (const t of tables) {
  dump += t.sql + ';\n';
  const rows = db.prepare(`SELECT * FROM "${t.name}"`).all();
  for (const r of rows) {
    const cols = Object.keys(r).map(k => `"${k}"`).join(', ');
    const vals = Object.values(r).map(v => {
      if (v === null || v === undefined) return 'NULL';
      if (typeof v === 'number') return v;
      return `'` + String(v).replace(/'/g, `''`) + `'`;
    }).join(', ');
    dump += `INSERT INTO "${t.name}" (${cols}) VALUES (${vals});\n`;
  }
}
fs.writeFileSync('d1-dump.sql', dump, 'utf8');
console.log('Successfully dumped', tables.length, 'tables to d1-dump.sql. File size:', fs.statSync('d1-dump.sql').size);
