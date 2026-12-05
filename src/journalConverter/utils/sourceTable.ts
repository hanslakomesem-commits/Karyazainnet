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
