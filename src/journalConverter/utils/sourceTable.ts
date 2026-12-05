// One atomic source block per Word table. Native note markers remain inside cells
// so the existing citation and provenance checks see every original anchor.
export type SourceTableCell={text:string;span:number};
export type SourceTable=SourceTableCell[][];
const prefix='[[ZAIN_TABLE]]';
export const isSourceTable=(s:string)=>s.startsWith(prefix);
export function encodeSourceTable(rows:SourceTable):string{
 return prefix+JSON.stringify(rows.map(row=>row.map(c=>({text:c.text.replace(/\s+/g,' ').trim(),span:c.span}))));
}
export function decodeSourceTable(s:string):SourceTable|null{
 if(!isSourceTable(s))return null;
 const rows=JSON.parse(s.slice(prefix.length)) as SourceTable;
 if(!Array.isArray(rows)||!rows.length||rows.some(r=>!Array.isArray(r)||!r.length||r.some(c=>!c||typeof c.text!=='string'||!Number.isInteger(c.span)||c.span<1||c.span>100)))throw Error('Struktur tabel sumber tidak valid. Periksa Word asli.');
 return rows;
}
export function articleSourceTables(text:string):SourceTable[]{
 return text.split(/\n+/).flatMap(line=>{const table=decodeSourceTable(line.trim());return table?[table]:[];});
}

// Compare item-level survey tables only. Match respondent IDs and item ordinals,
// so a reordered table or a repeated copy of the same variable is handled correctly.
export function respondentMatrix(rows: SourceTable) {
  const headers = rows[0]?.map(cell => cell.text.trim().toUpperCase());
  if (!headers || !/^(?:NO\.?\s*)?RESPONDEN$/.test(headers[0])) return;
  const end = /^(?:TOTAL|JUMLAH)$/.test(headers.at(-1) || '') ? headers.length - 1 : headers.length;
  const items = headers.slice(1, end).map(label => /^([A-Z]+\d*)[._-](\d+)$/.exec(label) || /^([A-Z]+)(\d+)$/.exec(label));
  const variable = items[0]?.[1];
  if (!variable || items.length < 2 || items.some((item, i) => item?.[1] !== variable || Number(item[2]) !== i + 1)) return;
  const respondents = new Map<string, string[]>();
  for (const row of rows.slice(1)) {
    const id = row[0]?.text.trim();
    const values = row.slice(1, end).map(cell => cell.text.trim());
    if (!id || !/^\d+$/.test(id) || respondents.has(id) || values.length !== items.length ||
        !values.every(value => /^\d+$/.test(value))) return;
    respondents.set(id, values);
  }
  if (respondents.size < 3 || new Set([...respondents.values()].map(values => values.join(','))).size < 2) return;
  const signature = JSON.stringify([...respondents].sort(([a], [b]) => a.localeCompare(b)));
  return { variable, signature, respondents: respondents.size, items: items.length };
}
