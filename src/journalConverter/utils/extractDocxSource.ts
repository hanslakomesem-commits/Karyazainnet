import {encodeSourceTable,respondentMatrix,type SourceTable} from './sourceTable';
import JSZip from 'jszip';

export function collectItalicRanges(parts: Array<{ text: string; italic: boolean }>) {
  let text = '';
  let pendingSpace = false;
  const ranges: Array<[number, number]> = [];
  for (const part of parts) {
    for (const token of part.text.split(/(\s+)/).filter(Boolean)) {
      if (/^\s+$/.test(token)) {
        pendingSpace = text.length > 0;
        continue;
      }
      if (pendingSpace) text += ' ';
      pendingSpace = false;
      const start = text.length;
      text += token;
      if (part.italic) {
        const last = ranges[ranges.length - 1];
        if (last && /^\s*$/.test(text.slice(last[1], start))) last[1] = text.length;
        else ranges.push([start, text.length]);
      }
    }
  }
  return { text, ranges };
}

/** Reads the DOCX body and real OOXML footnote IDs without asking an AI to reconstruct citations. */
export async function extractDocxSource(file: File): Promise<{
  rawText: string;
  sourceFootnotes: Record<string, string>;
  sourceItalicRanges: Record<string, Array<[number, number]>>;
  tableWarnings:string[];
}> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const documentEntry = zip.file('word/document.xml');
  if (!documentEntry) throw new Error('DOCX tidak memiliki word/document.xml');
  const NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const parser = new DOMParser();
  const parseXml = async (entry: JSZip.JSZipObject) => {
    const xml = parser.parseFromString(await entry.async('string'), 'application/xml');
    if (xml.getElementsByTagName('parsererror').length) throw new Error('XML Word tidak dapat dibaca.');
    return xml;
  };
  const doc = await parseXml(documentEntry);
  const tableWarnings: string[] = [];
  const mathNamespace = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
  const readMath = (node: Element): string => {
    const children = Array.from(node.children).filter(child => child.namespaceURI === mathNamespace);
    const part = (name: string) => children.find(child => child.localName === name);
    const operand = (name: string) => {
      const child = part(name);
      if (!child) throw Error('missing math operand');
      const text = readMath(child);
      return /^[\p{L}\p{N}.,]+$/u.test(text) ? text : '(' + text + ')';
    };
    switch (node.localName) {
      case 't': return node.textContent || '';
      case 'f': return '(' + operand('num') + '/' + operand('den') + ')';
      case 'sSub': return operand('e') + '_' + operand('sub');
      case 'sSup': return operand('e') + '^' + operand('sup');
      case 'oMath': case 'r': case 'e': case 'num': case 'den':
      case 'sub': case 'sup': case 'borderBox':
        return children.filter(child => !child.localName.endsWith('Pr')).map(readMath).join('');
      default: throw Error('unsupported math operator');
    }
  };
  const paragraphText = (p: Element, withMarkers: boolean, onText?: (text: string, italic: boolean) => void) => {
    const chunks: string[] = [];
    const append = (text: string, italic = false) => {
      chunks.push(text);
      onText?.(text, italic);
    };
    const walk = (node: Node, inheritedItalic = false) => {
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as Element;
      if (el.namespaceURI === mathNamespace && el.localName === 'oMath') {
        try { append(readMath(el)); }
        catch {
          append('[Periksa rumus pada Word sumber]');
          tableWarnings.push('Rumus Word kompleks perlu diperiksa pada posisi yang ditandai di artikel.');
        }
        return;
      }
      let italic = inheritedItalic;
      if (el.namespaceURI === NS) {
        if (['rPr', 'pPr', 'del', 'delText', 'moveFrom'].includes(el.localName)) return;
        if (el.localName === 'r' && onText) {
          const props = Array.from(el.children).find(child => child.namespaceURI === NS && child.localName === 'rPr');
          italic = !!props && Array.from(props.children).some(child => {
            const value = child.getAttributeNS(NS, 'val');
            return child.namespaceURI === NS && child.localName === 'i' && !/^(?:false|0|off)$/i.test(value || '');
          });
        }
        if (el.localName === 't') {
          append(el.textContent || '', italic);
          return;
        }
        if (el.localName === 'tab') { append('\t'); return; }
        if (el.localName === 'br' || el.localName === 'cr') { append('\n'); return; }
        if (withMarkers && el.localName === 'footnoteReference') {
          const id = el.getAttributeNS(NS, 'id') || el.getAttribute('w:id');
          if (id && Number(id) > 0) chunks.push(`[^${id}]`);
          return;
        }
      }
      Array.from(node.childNodes).forEach(child => walk(child, italic));
    };
    walk(p);
    return chunks.join('').trim();
  };
  const body = doc.getElementsByTagNameNS(NS, 'body')[0];
  if (!body) throw new Error('Body dokumen Word tidak ditemukan.');
  const seen = new Map<string, Array<[number, number]> | null>();

  const paragraphBlock = (p:Element) => {
    const parts: Array<{ text: string; italic: boolean }> = [];
    const withNotes = paragraphText(p, true, (text, italic) => parts.push({ text, italic }));
    const { text, ranges } = collectItalicRanges(parts);
    if (text) {
      if (!seen.has(text)) seen.set(text, ranges);
      else if (JSON.stringify(seen.get(text)) !== JSON.stringify(ranges)) seen.set(text, null);
    }
    return withNotes;
  };
  const direct=(el:Element,name:string)=>Array.from(el.children).filter(x=>x.namespaceURI===NS&&x.localName===name);
  const matrices = new Map<string, string>();
  const blocks:string[]=[];
  const walkBody=(el:Element)=>{
    if(el.namespaceURI!==NS)return;
    if(el.localName==='p'){const t=paragraphBlock(el);if(t)blocks.push(t);return;}
    if(el.localName==='tbl'){
      const rows:SourceTable=direct(el,'tr').map(tr=>direct(tr,'tc').map(tc=>{
        const props=direct(tc,'tcPr')[0];const span=props&&direct(props,'gridSpan')[0];
        const n=Number(span?.getAttributeNS(NS,'val')||span?.getAttribute('w:val')||1);
        if((props&&direct(props,'vMerge').length)||tc.getElementsByTagNameNS(NS,'tbl').length)tableWarnings.push('Tabel dengan gabungan vertikal atau tabel bertingkat: isi sel dipertahankan; periksa geometri asli.');
        return {text:Array.from(tc.getElementsByTagNameNS(NS,'p')).map(p=>paragraphText(p,true)).filter(Boolean).join(' '),span:Number.isInteger(n)&&n>=1&&n<=100?n:1};
      })).filter(r=>r.length);
      if (rows.length) {
        const matrix = respondentMatrix(rows);
        if (matrix) {
          const other = matrices.get(matrix.signature);
          if (other && other !== matrix.variable) {
            tableWarnings.push(`Periksa data skripsi sebelum menyetorkan artikel. Seluruh ${matrix.items} skor butir ${other} dan ${matrix.variable} identik untuk ${matrix.respondents} responden. Cocokkan hasil analisis dengan data asli.`);
          } else {
            matrices.set(matrix.signature, matrix.variable);
          }
        }
        blocks.push(encodeSourceTable(rows));
      }
      return;
    }
    if(['sdt','sdtContent','customXml','ins'].includes(el.localName))Array.from(el.children).forEach(walkBody);
  };
  Array.from(body.children).forEach(walkBody);
  const paragraphs=blocks.filter(Boolean);
  if (!paragraphs.length) throw new Error('Dokumen Word tidak memuat teks yang bisa dibaca.');

  const sourceFootnotes: Record<string, string> = {};
  const footnotesEntry = zip.file('word/footnotes.xml');
  if (footnotesEntry) {
    const notesDoc = await parseXml(footnotesEntry);
    const notes = Array.from(notesDoc.getElementsByTagNameNS(NS, 'footnote'));
    for (const footnote of notes) {
      const id = footnote.getAttributeNS(NS, 'id') || footnote.getAttribute('w:id');
      if (!id || Number(id) <= 0) continue; // skips separator and continuation notes
      const lines = Array.from(footnote.getElementsByTagNameNS(NS, 'p'))
        .map(p => paragraphText(p, false)).filter(Boolean);
      if (lines.length) sourceFootnotes[id] = lines.join('\n');
    }
  }
  const sourceItalicRanges = Object.fromEntries([...seen].filter((entry): entry is [string, Array<[number, number]>] => !!entry[1]?.length));
  return { rawText: paragraphs.join('\n\n'), sourceFootnotes, sourceItalicRanges,tableWarnings:[...new Set(tableWarnings)] };
}
