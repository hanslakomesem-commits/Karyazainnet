export type Field={k:string;b:number[];size:number;color:number;font:string;t?:string};
export type Template={page:number;fields:Field[];photo:[number,number,number,number,string]};
export type Manifest={version:string;width:number;height:number;templates:Template[]};
export type CoverData={gender:'male'|'female';name:string;parent:string;relation:string;event:string;birth:string;death:string;family:string;children:string;inlaws:string;address:string;photoMode:boolean;zoom:number;offsetX:number;offsetY:number};
export const initial:CoverData={gender:'male',name:'',parent:'',relation:'Bin',event:'Mengenang 1000 hari wafatnya',birth:'',death:'',family:'',children:'',inlaws:'',address:'',photoMode:true,zoom:1,offsetX:0,offsetY:0};
export const titleFor=(gender:CoverData['gender'])=>gender==='female'?'Almarhumah':'Almarhum';
export const prayerText=(text:string,gender:CoverData['gender'])=>text.replace(/almarhum(?:ah)?/gi,titleFor(gender));
export function validateManifest(m:any):Manifest{
 if(m?.version!=='ZAINNET_YASIN31_V1'||Math.abs(m.width-651.968)>0.2||Math.abs(m.height-439.37)>0.2||!Array.isArray(m.templates)||m.templates.length!==31)throw Error('Paket master bukan 31 desain resmi ZAIN.NET.');
 const keys=new Set(['event','name','parent','honor','birth','death','prayer','address','backName','backParent','backHonor','family','children','inlaws']);
 for(const [i,t] of m.templates.entries()){
  if(t.page!==i+1||!Array.isArray(t.fields)||t.fields.length>80||!Array.isArray(t.photo)||t.photo.length!==5||!['ornate','star','ellipse'].includes(t.photo[4]))throw Error('Template '+(i+1)+' tidak valid.');
  const [x,y,x2,y2]=t.photo;if(![x,y,x2,y2].every(Number.isFinite)||x<256||x2>512||y<0||y2>512||x2<=x||y2<=y)throw Error('Bingkai foto tidak valid.');
  for(const f of t.fields)if(!keys.has(f.k)||!Array.isArray(f.b)||f.b.length!==4||!f.b.every(Number.isFinite)||f.b[0]<0||f.b[1]<0||f.b[2]>m.width+1||f.b[3]>m.height+1||f.b[2]<=f.b[0]||f.b[3]<=f.b[1]||!Number.isFinite(f.size)||f.size<3||f.size>80||!Number.isInteger(f.color)||f.color<0||f.color>0xffffff||(f.k==='prayer'&&(typeof f.t!=='string'||f.t.length>200)))throw Error('Posisi teks master tidak valid.');
  for(const k of ['event','name','parent','birth','death'])if(!t.fields.some((f:Field)=>f.k===k))throw Error('Data isian desain '+(i+1)+' tidak lengkap.');
 }
 return m;
}
function fontFor(f:Field){
 if(/Lobster|Ramadhan|Berkshire|Corsiva/i.test(f.font))return 'italic bold';
 if(/Bold|Bebas/i.test(f.font))return 'bold';
 return 'normal';
}
function familyFor(f:Field){
 if(/Lobster|Ramadhan|Berkshire|Corsiva/i.test(f.font))return '"'+f.font.replace(/[^a-zA-Z0-9 .-]/g,'')+'", Georgia, serif';
 return 'Arial, sans-serif';
}
function drawText(ctx:CanvasRenderingContext2D,f:Field,value:string,maxWidth:number,center?:number){
 if(!value)return;
 let size=f.size;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#'+f.color.toString(16).padStart(6,'0');
 const font=()=>ctx.font=fontFor(f)+' '+size+'px '+familyFor(f);font();
 while(ctx.measureText(value).width>maxWidth&&size>4){size-=0.3;font();}
 if(ctx.measureText(value).width>maxWidth)throw Error('Tulisan terlalu panjang: '+value.slice(0,30));
 ctx.lineJoin='round';
 if(['name','parent','backName','backParent','honor','backHonor'].includes(f.k)&&/Lobster|Ramadhan/i.test(f.font)){
  ctx.strokeStyle=f.color===0xffffff?'#202020':'#ffffff';ctx.lineWidth=Math.min(1.2,size*.05);ctx.strokeText(value,center??(f.b[0]+f.b[2])/2,(f.b[1]+f.b[3])/2);
 }
 ctx.fillText(value,center??(f.b[0]+f.b[2])/2,(f.b[1]+f.b[3])/2);
}
export function drawOverlay(canvas:HTMLCanvasElement,m:Manifest,t:Template,d:CoverData,photo:HTMLImageElement|null,width:number){
 canvas.width=width;canvas.height=Math.round(width*m.height/m.width);const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas tidak tersedia.');
 ctx.scale(canvas.width/m.width,canvas.height/m.height);
 if(d.photoMode&&photo){
  const [a,b,c,e,shape]=t.photo,x=a*m.width/512,y=b*m.height/512,w=(c-a)*m.width/512,h=(e-b)*m.height/512;
  ctx.save();ctx.beginPath();
  if(shape==='ellipse')ctx.ellipse(x+w/2,y+h/2,w/2,h/2,0,0,Math.PI*2);
  else {
   const pts=shape==='star'?[[.5,0],[.71,.19],[.86,.19],[.86,.36],[1,.5],[.86,.65],[.86,.81],[.71,.81],[.5,1],[.29,.81],[.14,.81],[.14,.65],[0,.5],[.14,.36],[.14,.19],[.29,.19]]:[[.5,0],[.65,.12],[.84,.19],[.88,.36],[1,.5],[.88,.64],[.84,.81],[.65,.88],[.5,1],[.35,.88],[.16,.81],[.12,.64],[0,.5],[.12,.36],[.16,.19],[.35,.12]];
   pts.forEach(([px,py],i)=>i?ctx.lineTo(x+px*w,y+py*h):ctx.moveTo(x+px*w,y+py*h));ctx.closePath();
  }
  ctx.clip();const s=Math.max(w/photo.naturalWidth,h/photo.naturalHeight)*Math.max(1,d.zoom),pw=photo.naturalWidth*s,ph=photo.naturalHeight*s;
  const ox=(pw-w)/2*Math.max(-1,Math.min(1,d.offsetX)),oy=(ph-h)/2*Math.max(-1,Math.min(1,d.offsetY));
  ctx.drawImage(photo,x+(w-pw)/2+ox,y+(h-ph)/2+oy,pw,ph);ctx.restore();
 }
 const list=(v:string)=>v.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const children=list(d.children),inlaws=list(d.inlaws),address=list(d.address);
 let child=0,inlaw=0,addr=0;
 for(const f of t.fields){
  let value='',max=f.b[2]-f.b[0],center: number|undefined;
  const relation=d.parent.trim()?[d.relation,d.parent.trim()].filter(Boolean).join(' '):'';
  switch(f.k){
   case 'event':value=d.event;max=Math.min(240,max*1.3);break;
   case 'name':value=d.name;max=t.page===16?155:Math.min(245,Math.max(max,180));break;
   case 'parent':value=relation;max=t.page===16?155:Math.min(230,Math.max(max,160));break;
   case 'honor':value=t.page===22?titleFor(d.gender):d.gender==='female'?'Ibu':'Bapak';break;
   case 'birth':value=d.birth?'Lahir '+d.birth:'';max=t.page===22?145:155;break;
   case 'death':value=d.death?'Wafat '+d.death:'';max=t.page===22?145:155;break;
   case 'prayer':value=prayerText(f.t||'',d.gender);max=Math.max(max+8, Math.min(246,max*1.15));break;
   case 'family':value=d.family||('Keluarga '+d.name);max=180;break;
   case 'children':value=children[child]?String(child+1)+'. '+children[child]:'';child++;max=115;center=123;break;
   case 'inlaws':value=inlaws[inlaw++]||'';max=80;center=220;break;
   case 'address':value=address[addr++]||'';max=116;break;
   case 'backName':value=d.name;max=125;break;
   case 'backParent':value=relation;max=120;break;
   case 'backHonor':value=d.gender==='female'?'Ibu':'Bapak';break;
  }
  drawText(ctx,f,value,max,center);
 }
}
