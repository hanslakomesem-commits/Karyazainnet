import {noteDefinition,noteContinuation,reconstructLayout,type LayoutBlock} from './documentReconstruction';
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

  // Word can display "BAB I" via a numbering level inherited from Heading 1.
  // Restore only chapter labels proven by the numbering definition, never
  // invent labels for arbitrary headings or modify source prose/citations.
  const stylesEntry=zip.file('word/styles.xml'), numberingEntry=zip.file('word/numbering.xml');
  const stylesDoc=stylesEntry?await parseXml(stylesEntry):null;
  const numberingDoc=numberingEntry?await parseXml(numberingEntry):null;
  const child=(el:Element|null|undefined,name:string)=>Array.from(el?.children||[]).find(x=>x.namespaceURI===NS&&x.localName===name);
  const val=(el:Element|null|undefined)=>el?.getAttributeNS(NS,'val')||'';
  const styles=new Map(Array.from(stylesDoc?.getElementsByTagNameNS(NS,'style')||[]).map(s=>[s.getAttributeNS(NS,'styleId'),s]));
  const nums=new Map(Array.from(numberingDoc?.getElementsByTagNameNS(NS,'num')||[]).map(n=>[n.getAttributeNS(NS,'numId'),n]));
  const abstracts=new Map(Array.from(numberingDoc?.getElementsByTagNameNS(NS,'abstractNum')||[]).map(n=>[n.getAttributeNS(NS,'abstractNumId'),n]));
  const chapterCounters=new Map<string,number>();
  const chapterTitle=/^(?:pendahuluan|kajian (?:pustaka|teori|literatur|kepustakaan)|landasan teori|tinjauan pustaka|metode(?: penelitian)?|metodologi(?: penelitian)?|hasil(?: penelitian)?(?: dan pembahasan)?|paparan data(?:\s*[,;]?\s*(?:dan\s+)?temuan(?: penelitian)?(?: dan pembahasan)?)?|pembahasan|penutup|kesimpulan(?: dan saran)?|simpulan(?: dan saran)?)\s*[:.]?$/i;
  const chapterLabel=(p:Element,text:string)=>{
    const props=child(p,'pPr'), styleId=val(child(props,'pStyle'));
    let numId=val(child(child(props,'numPr'),'numId'));
    let level=val(child(child(props,'numPr'),'ilvl'));
    const visited=new Set<string>();
    for(let id=styleId;id&&!visited.has(id);){
      visited.add(id);
      const style=styles.get(id), np=child(child(style,'pPr'),'numPr');
      if(!numId)numId=val(child(np,'numId'));
      if(!level)level=val(child(np,'ilvl'));
      id=val(child(style,'basedOn'));
    }
    if(!numId||numId==='0'||!text.trim())return text;
    const num=nums.get(numId), abs=abstracts.get(val(child(num,'abstractNumId')));
    const levels=Array.from(abs?.children||[]).filter(x=>x.namespaceURI===NS&&x.localName==='lvl');
    const linked=levels.find(x=>val(child(x,'pStyle'))===styleId&&!!styleId);
    const ilvl=level||linked?.getAttributeNS(NS,'ilvl')||'0';
    const override=Array.from(num?.children||[]).find(x=>x.namespaceURI===NS&&x.localName==='lvlOverride'&&x.getAttributeNS(NS,'ilvl')===ilvl);
    const def=child(override,'lvl')||levels.find(x=>x.getAttributeNS(NS,'ilvl')===ilvl);
    const format=val(child(def,'lvlText')), kind=val(child(def,'numFmt'));
    if(ilvl!=='0'||!/^BAB\s+%1\s*[.:\-–—]?\s*$/i.test(format)||!['upperRoman','lowerRoman','decimal'].includes(kind))return text;
    const explicit=text.match(/^BAB\s+(VIII|VII|VI|IV|III|II|V|I|[1-8])\b/i);
    const roman=['','I','II','III','IV','V','VI','VII','VIII'];
    if(explicit){chapterCounters.set(numId,/^\d+$/.test(explicit[1])?Number(explicit[1]):roman.indexOf(explicit[1].toUpperCase()));return text;}
    if(!chapterTitle.test(text.replace(/\s+/g,' ').trim()))return text;
    const start=Number(val(child(override,'startOverride'))||val(child(def,'start'))||1);
    const index=(chapterCounters.get(numId)??(start-1))+1;
    chapterCounters.set(numId,index);
    if(index<1||index>8)return text;
    return 'BAB '+(kind==='decimal'?index:roman[index])+' '+text;
  };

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
  const reconstructedNotes:Record<string,string>={};
  const noteParagraphs=new Map<Element,string>();
  const superscript=(el:Element)=>el.getElementsByTagNameNS(NS,'vertAlign')[0]?.getAttributeNS(NS,'val')==='superscript';
  const runText=(el:Element)=>Array.from(el.getElementsByTagNameNS(NS,'t')).map(t=>t.textContent||'').join('');
  const bodyParagraphs=Array.from(doc.getElementsByTagNameNS(NS,'body')[0]?.children||[]).filter(el=>el.namespaceURI===NS&&el.localName==='p');
  if(!zip.file('word/footnotes.xml')){
   const definitions=new Map<string,{p:Element;text:string}[]>();
   const anchors=new Set<string>();
   for(const p of bodyParagraphs){
    const runs=Array.from(p.getElementsByTagNameNS(NS,'r')).filter(r=>runText(r).trim());
    const first=runs[0];if(!first)continue;
    const sizes=runs.map(r=>r.getElementsByTagNameNS(NS,'sz')[0]?.getAttributeNS(NS,'val')||'');
    const found=superscript(first)?noteDefinition(runText(first),runText(p).trim(),sizes):null;
    if(found){definitions.set(found.id,[...(definitions.get(found.id)||[]),{p,text:found.text}]);}
    else for(const r of runs)if(superscript(r)&&/^[1-9]\d{0,3}$/.test(runText(r).trim()))anchors.add(runText(r).trim());
   }
   for(const [id,defs] of definitions)if(defs.length===1&&anchors.has(id)){reconstructedNotes[id]=defs[0].text;noteParagraphs.set(defs[0].p,id);}
   if(Object.keys(reconstructedNotes).length>=2&&Object.keys(reconstructedNotes).length/Math.max(1,anchors.size)>=.6){
    let lastId='';
    for(const p of bodyParagraphs){
     if(noteParagraphs.has(p)){lastId=noteParagraphs.get(p)!;continue;}
     const t=runText(p).trim();if(!t)continue;
     const runs=Array.from(p.getElementsByTagNameNS(NS,'r')).filter(r=>runText(r).trim());
     const sizes=runs.map(r=>r.getElementsByTagNameNS(NS,'sz')[0]?.getAttributeNS(NS,'val')||'');
     const continuation=noteContinuation(t,sizes,reconstructedNotes[lastId]||'');
     if(continuation!==null){reconstructedNotes[lastId]+=continuation;noteParagraphs.set(p,lastId);}
    }
    tableWarnings.push('V15: dokumen Word hasil konversi terdeteksi; '+Object.keys(reconstructedNotes).length+' definisi catatan kaki dicocokkan dengan superscript asli.');
    const unresolved=[...anchors].filter(id=>!reconstructedNotes[id]);if(unresolved.length)tableWarnings.push('V15: '+unresolved.length+' superscript belum dapat dipastikan sebagai footnote; angka sumber dipertahankan untuk pemeriksaan.');
   }else{for(const id of Object.keys(reconstructedNotes))delete reconstructedNotes[id];noteParagraphs.clear();}
  }
  const converted=noteParagraphs.size>0;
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
        if(withMarkers&&converted&&el.localName==='r'&&superscript(el)){
          const id=runText(el).trim();
          if(reconstructedNotes[id]&&!noteParagraphs.has(p)&&!/(?:\b(?:[RrXxYy]|cm|mm|km)|\d)\s*$/.test(chunks.join(''))){chunks.push('[^'+id+']');return;}
        }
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
  const layout:LayoutBlock[]=[];
  const walkBody=(el:Element)=>{
    if(el.namespaceURI!==NS)return;
    if(el.localName==='p'){
      const tocStyle=el.getElementsByTagNameNS(NS,'pStyle')[0]?.getAttributeNS(NS,'val')||'';
      const instructions=Array.from(el.getElementsByTagNameNS(NS,'instrText')).map(n=>n.textContent||'').join(' ');
      if(/^(?:TOC|TableofContents|DaftarIsi)\s*\d*$/i.test(tocStyle)||/\b(?:TOC|PAGEREF)\b/i.test(instructions))return;
      if(converted&&noteParagraphs.has(el)){layout.push({text:runText(el),noteId:noteParagraphs.get(el)});return;}
      const t=chapterLabel(el,paragraphBlock(el));
      if(t){
       blocks.push(t);
       const style=el.getElementsByTagNameNS(NS,'pStyle')[0]?.getAttributeNS(NS,'val')||'';
       const indent=el.getElementsByTagNameNS(NS,'ind')[0]?.getAttributeNS(NS,'firstLine');
       layout.push({text:t,heading:/^Heading/i.test(style),firstLine:!!indent&&Number(indent)>0,page:converted&&/^\d{1,3}$/.test(t)});
      }
      return;
    }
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
        const encoded=encodeSourceTable(rows);blocks.push(encoded);layout.push({text:encoded});
      }
      return;
    }
    if(el.localName==='sdt'){
      const gallery=el.getElementsByTagNameNS(NS,'docPartGallery')[0]?.getAttributeNS(NS,'val')||'';
      const field=Array.from(el.getElementsByTagNameNS(NS,'instrText')).map(n=>n.textContent||'').join(' ');
      if(/table of contents|daftar isi/i.test(gallery)||/\bTOC\b/i.test(field))return;
    }
    if(['sdt','sdtContent','customXml','ins'].includes(el.localName))Array.from(el.children).forEach(walkBody);
  };
  Array.from(body.children).forEach(walkBody);
  const repaired=converted?reconstructLayout(layout):null;
  const paragraphs=(repaired?repaired.blocks.map(b=>b.text):blocks).filter(Boolean);
  if(repaired?.joins)tableWarnings.push('V15: '+repaired.joins+' sambungan paragraf/bukti dipulihkan dari tata letak asli.');
  if (!paragraphs.length) throw new Error('Dokumen Word tidak memuat teks yang bisa dibaca.');

  const sourceFootnotes: Record<string, string> = {...reconstructedNotes};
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
  if(repaired){for(const value of paragraphs){const key=value.replace(/\[\^\d+\]/g,'').replace(/\s+/g,' ').trim();if(seen.has(key))continue;const ranges:Array<[number,number]>=[];for(const [part,spans] of seen){if(!spans?.length||part.length<4)continue;const pos=key.indexOf(part);if(pos>=0&&key.indexOf(part,pos+1)<0)for(const [a,b] of spans)ranges.push([pos+a,pos+b]);}if(ranges.length)seen.set(key,ranges.sort((a,b)=>a[0]-b[0]));}}
  const sourceItalicRanges = Object.fromEntries([...seen].filter((entry): entry is [string, Array<[number, number]>] => !!entry[1]?.length));
  return { rawText: paragraphs.join('\n\n'), sourceFootnotes, sourceItalicRanges,tableWarnings:[...new Set(tableWarnings)] };
}
