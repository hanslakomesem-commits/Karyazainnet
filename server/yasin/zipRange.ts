import {inflateRawSync} from 'node:zlib';
type ReadRange=(start:number,end:number)=>Promise<Buffer>;
type Entry={name:string;offset:number;end:number;compressed:number;size:number;crc:number;flags:number;method:number};
const bad=()=>Error('ZIP master tidak valid.');
function requireOK(ok:unknown):asserts ok {if(!ok)throw bad();}
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0);return i>>>0;});
function crc32(data:Buffer){let c=0xffffffff;for(const b of data)c=(c>>>8)^crcTable[(c^b)&255];return (c^0xffffffff)>>>0;}
export async function readZipDirectory(size:number,read:ReadRange){
 requireOK(Number.isSafeInteger(size)&&size>=22&&size<=65*1024*1024);
 const start=Math.max(0,size-65557),tail=await read(start,size-1);
 requireOK(tail.length===size-start);
 let e=-1;
 for(let i=tail.length-22;i>=0;i--)if(tail.readUInt32LE(i)===0x06054b50&&i+22+tail.readUInt16LE(i+20)===tail.length){e=i;break;}
 requireOK(e>=0);
 const count=tail.readUInt16LE(e+10),length=tail.readUInt32LE(e+12),offset=tail.readUInt32LE(e+16);
 requireOK(tail.readUInt16LE(e+4)===0&&tail.readUInt16LE(e+6)===0&&tail.readUInt16LE(e+8)===count&&count>0&&count<=200&&length>0&&length<=1024*1024&&offset+length===start+e);
 const cd=offset>=start?tail.subarray(offset-start,offset-start+length):await read(offset,offset+length-1);
 requireOK(cd.length===length);
 const map=new Map<string,Entry>();let p=0;
 for(let i=0;i<count;i++){
  requireOK(p+46<=length&&cd.readUInt32LE(p)===0x02014b50);
  const flags=cd.readUInt16LE(p+8),method=cd.readUInt16LE(p+10),crc=cd.readUInt32LE(p+16),compressed=cd.readUInt32LE(p+20),expanded=cd.readUInt32LE(p+24),n=cd.readUInt16LE(p+28),x=cd.readUInt16LE(p+30),c=cd.readUInt16LE(p+32),local=cd.readUInt32LE(p+42);
  requireOK(p+46+n+x+c<=length&&n>0&&!(flags&1)&&[0,8].includes(method)&&cd.readUInt16LE(p+34)===0&&local<offset&&compressed<=size&&expanded<=128*1024*1024);
  const name=cd.subarray(p+46,p+46+n).toString('utf8');
  requireOK(!map.has(name));
  map.set(name,{name,offset:local,end:offset,compressed,size:expanded,crc,flags,method});p+=46+n+x+c;
 }
 requireOK(p===length);
 const entries=[...map.values()].sort((a,b)=>a.offset-b.offset);
 for(let i=0;i<entries.length;i++){const a=entries[i];a.end=entries[i+1]?.offset??offset;requireOK(a.end>a.offset&&a.end-a.offset>=30+a.compressed);}
 return map;
}
export async function readZipEntry(entries:Map<string,Entry>,name:string,limit:number,read:ReadRange){
 const a=entries.get(name);requireOK(a&&a.size<=limit&&a.compressed<=limit+65536&&a.end-a.offset<=a.compressed+65536);
 const buf=await read(a.offset,a.end-1);
 requireOK(buf.length===a.end-a.offset&&buf.length>=30&&buf.readUInt32LE(0)===0x04034b50&&buf.readUInt16LE(6)===a.flags&&buf.readUInt16LE(8)===a.method);
 const n=buf.readUInt16LE(26),x=buf.readUInt16LE(28),start=30+n+x;
 requireOK(start+a.compressed<=buf.length&&buf.subarray(30,30+n).toString('utf8')===name);
 const raw=buf.subarray(start,start+a.compressed),data=a.method===0?raw:inflateRawSync(raw,{maxOutputLength:limit});
 requireOK(data.length===a.size&&crc32(data)===a.crc);return data;
}
