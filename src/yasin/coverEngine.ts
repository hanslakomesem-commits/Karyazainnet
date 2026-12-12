// Editable, resolution-independent Yasin cover artwork. Text and photo are never baked into a background.
export type Theme={name:string;back:string;front:string;ink:string;gold:string;accent:string;kind:number;light?:boolean;family?:boolean};
export const themes:Theme[]=[
{name:'Hijau Zamrud',back:'#073c2b',front:'#064632',ink:'#fff3d1',gold:'#e5b84c',accent:'#85af28',kind:0},
{name:'Biru Malam',back:'#071a34',front:'#092442',ink:'#fff4dc',gold:'#efc66a',accent:'#185384',kind:1},
{name:'Toska Emas',back:'#066f70',front:'#e0f6ef',ink:'#075552',gold:'#ce9b37',accent:'#20a9a1',kind:2,light:true},
{name:'Hijau Krem',back:'#063c2d',front:'#fff4de',ink:'#063c2d',gold:'#c99b38',accent:'#145b44',kind:3,light:true},
{name:'Biru Keluarga',back:'#0b2b63',front:'#0a326b',ink:'#fff5dc',gold:'#f0c361',accent:'#1b57a5',kind:1,family:true},
{name:'Ivory Floral',back:'#0a4434',front:'#fff9eb',ink:'#0a4434',gold:'#b88b35',accent:'#347b61',kind:4,light:true},
{name:'Biru Gelombang Emas',back:'#081f4b',front:'#0b3572',ink:'#fff5db',gold:'#ffd15b',accent:'#164a92',kind:5},
{name:'Kuning Royal',back:'#eec337',front:'#153c86',ink:'#fff4d3',gold:'#ffcf45',accent:'#183a77',kind:3},
{name:'Jingga Navy',back:'#112b62',front:'#102755',ink:'#fff2cf',gold:'#ffc44b',accent:'#e98419',kind:0},
{name:'Hijau Bintang',back:'#063d2d',front:'#07513a',ink:'#fff4d6',gold:'#eac15a',accent:'#178259',kind:6}
];
export type CoverData={name:string;parent:string;gender:string;event:string;birth:string;death:string;backText:string;family:string;mode:'photo'|'no-photo';zoom:number;offsetX:number;offsetY:number};
export const defaultPrayer='Assalamualaikum Wr. Wb.\n\nTerima kasih atas segala doa yang telah diberikan. Semoga Allah SWT menerima amal ibadahnya, mengampuni segala dosanya, melapangkan kuburnya, serta menempatkannya di tempat terbaik di sisi-Nya.\n\nAamiin Ya Rabbal Alamin.\nWassalamualaikum Wr. Wb.';
const TAU=Math.PI*2;
function rosette(c:CanvasRenderingContext2D,x:number,y:number,r:number,n=12){c.beginPath();for(let i=0;i<=n*24;i++){const a=i/(n*24)*TAU-Math.PI/2;const rr=r*(.85+.15*Math.cos(n*(a+Math.PI/2)));const xx=x+rr*Math.cos(a),yy=y+rr*Math.sin(a);i?c.lineTo(xx,yy):c.moveTo(xx,yy);}c.closePath();}
function arch(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number){c.beginPath();c.moveTo(x,y+h);c.lineTo(x,y+h*.26);c.bezierCurveTo(x,y+h*.12,x+w*.23,y+h*.2,x+w*.5,y);c.bezierCurveTo(x+w*.77,y+h*.2,x+w,y+h*.12,x+w,y+h*.26);c.lineTo(x+w,y+h);c.closePath();}
function line(c:CanvasRenderingContext2D,x:number,y:number,w:number,gold:string){c.strokeStyle=gold;c.lineWidth=1.6;c.beginPath();c.moveTo(x-w/2,y);c.lineTo(x-14,y);c.moveTo(x+14,y);c.lineTo(x+w/2,y);c.stroke();rosette(c,x,y,10,4);c.fillStyle=gold;c.fill();}
function lantern(c:CanvasRenderingContext2D,x:number,y:number,s:number,gold:string){c.save();c.translate(x,y);c.scale(s,s);c.strokeStyle=gold;c.lineWidth=1.4;c.beginPath();c.moveTo(0,-160);c.lineTo(0,-30);c.stroke();const g=c.createRadialGradient(0,13,2,0,13,38);g.addColorStop(0,'#fff7bd');g.addColorStop(.5,'#edbd5766');g.addColorStop(1,'#e8b34b00');c.fillStyle=g;c.fillRect(-40,-27,80,80);c.fillStyle=gold;c.beginPath();c.moveTo(-18,-10);c.quadraticCurveTo(-18,-24,0,-32);c.quadraticCurveTo(18,-24,18,-10);c.closePath();c.fill();c.strokeRect(-15,-8,30,44);c.fillStyle='#fff0a8';c.fillRect(-10,-3,20,34);c.strokeStyle='#a37227';c.beginPath();c.moveTo(0,-8);c.lineTo(0,36);c.stroke();c.fillStyle=gold;c.fillRect(-18,35,36,6);c.beginPath();c.moveTo(-15,41);c.lineTo(0,51);c.lineTo(15,41);c.fill();c.restore();}
function fit(c:CanvasRenderingContext2D,t:string,x:number,y:number,max:number,size:number,color:string,family='Georgia, serif',weight='bold'){if(!t)return;c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;while(size>9){c.font=weight+' '+size+'px '+family;if(c.measureText(t).width<=max)break;size--;}c.fillText(t,x,y,max);}
function wrap(c:CanvasRenderingContext2D,t:string,max:number){const out:string[]=[];for(const p of t.split('\n')){let row='';for(const word of p.split(/\s+/)){if(!word)continue;const next=row?row+' '+word:word;if(row&&c.measureText(next).width>max){out.push(row);row=word;}else row=next;}out.push(row);}return out;}
function paragraph(c:CanvasRenderingContext2D,t:string,x:number,y:number,max:number,height:number,color:string,start=17){let size=start,rows:string[]=[];do{c.font=size+'px Georgia, serif';rows=wrap(c,t,max);if(rows.length*size*1.4<=height||size<=10)break;size--;}while(true);c.textAlign='center';c.textBaseline='top';c.fillStyle=color;rows.forEach((row,i)=>c.fillText(row,x,y+i*size*1.4,max));}
export function coverPixels(width:number,height:number,dpi=300,bleed=0){return {width:Math.round((width+bleed*2)*dpi/25.4),height:Math.round((height+bleed*2)*dpi/25.4)};}
export function renderCover(canvas:HTMLCanvasElement,theme:Theme,d:CoverData,photo:HTMLImageElement|null,width:number,height:number,preview=false){
 const c=canvas.getContext('2d');if(!c)throw Error('Canvas tidak tersedia');
 // 600 x 810 per panel; physical dimensions determine output resolution.
 const W=1200,H=810;
 canvas.width=width;canvas.height=height;c.setTransform(width/W,0,0,height/H,0,0);
 const g=theme.gold,backInk=theme.kind===3&&theme.back==='#eec337'?'#102755':'#fff5dc';
 for(let side=0;side<2;side++){const x=side*600,bg=side?theme.front:theme.back;const ink=side?theme.ink:backInk;
 const grad=c.createLinearGradient(x,0,x+600,H);grad.addColorStop(0,bg);grad.addColorStop(1,theme.light&&side?'#fffdf4':bg);c.fillStyle=grad;c.fillRect(x,0,600,H);
 c.save();c.beginPath();c.rect(x,0,600,H);c.clip();
 c.globalAlpha=.12;c.strokeStyle=g;c.lineWidth=.7;for(let yy=0;yy<H+40;yy+=44)for(let xx=x-22;xx<x+640;xx+=44){rosette(c,xx+(yy%88?22:0),yy,25,8);c.stroke();}c.globalAlpha=1;
 if(theme.kind===0||theme.kind===3){c.fillStyle=theme.accent;c.fillRect(x,0,600,165);c.fillStyle=bg;arch(c,x+18,13,564,H-13);c.fill();c.strokeStyle=g;c.lineWidth=5;c.stroke();}
 else {arch(c,x+20,20,560,H-40);c.strokeStyle=g;c.lineWidth=4;c.stroke();arch(c,x+28,30,544,H-58);c.lineWidth=1;c.stroke();}
 c.strokeStyle=g;c.lineWidth=2;c.strokeRect(x+12,12,576,H-24);
 for(const xx of [x+35,x+565])for(const yy of [35,775]){rosette(c,xx,yy,48,8);c.strokeStyle=g;c.lineWidth=2;c.stroke();rosette(c,xx,yy,30,8);c.stroke();}
 if(theme.kind===6){c.strokeStyle=g;for(let k=0;k<3;k++){c.beginPath();c.moveTo(x,20+k*16);c.quadraticCurveTo(x+300,150+k*10,x+600,20+k*16);c.stroke();}for(let k=0;k<5;k++){rosette(c,x+60+k*120,75+(k%2)*18,10,5);c.fillStyle=g;c.fill();}}
 if(theme.kind!==4){lantern(c,x+72,155,.85,g);lantern(c,x+528,155,.85,g);}
 if(side===0){
  const family=theme.family&&d.family.trim();
  const cy=family?178:225,r=family?105:142;
  rosette(c,x+300,cy,r,8);c.fillStyle=theme.back==='#eec337'?'#102755':theme.back;c.fill();c.strokeStyle=g;c.lineWidth=5;c.stroke();
  rosette(c,x+300,cy,r-13,8);c.lineWidth=1.5;c.stroke();
  fit(c,'سُورَةُ يسٓ',x+300,cy-14,r*1.55,family?39:51,g,'Arial, serif','bold');
  fit(c,'SURAT YASIN',x+300,cy+43,r*1.65,25,theme.back==='#eec337'?'#fff4d3':backInk);
  line(c,x+300,family?310:395,280,g);
  fit(c,'TAHLIL • ISTIGHOSAH',x+300,family?337:430,460,25,backInk);
  if(family){fit(c,'Keluarga',x+300,382,450,27,g);paragraph(c,d.family,x+300,415,465,315,backInk,20);}
  else if(d.backText.trim())paragraph(c,d.backText,x+300,478,465,253,backInk,18);
  line(c,x+300,748,230,g);
 }else{
  fit(c,'سُورَةُ يسٓ',x+300,92,390,45,ink,'Arial, serif');
  fit(c,'Yasin & Tahlil',x+300,158,470,56,ink,'Georgia, serif','italic bold');
  line(c,x+300,202,270,g);
  const cy=d.mode==='no-photo'?340:350,r=theme.kind===4?112:128;
  if(theme.kind===5){c.fillStyle=g;c.beginPath();c.moveTo(x,508);c.quadraticCurveTo(x+300,435,x+600,510);c.lineTo(x+600,645);c.quadraticCurveTo(x+300,580,x,650);c.closePath();c.fill();}
  const frame=()=>{if([1,5,6].includes(theme.kind))rosette(c,x+300,cy,r,8);else{c.beginPath();c.arc(x+300,cy,r,0,TAU);}};
  frame();c.fillStyle=g;c.fill();c.strokeStyle=theme.light?'#9a6923':'#ffecae';c.lineWidth=3;c.stroke();
  c.save();c.translate(x+300,cy);const inner=r-10;if([1,5,6].includes(theme.kind))rosette(c,0,0,inner,8);else{c.beginPath();c.arc(0,0,inner,0,TAU);}c.clip();c.fillStyle=theme.light?'#fff7e7':theme.back;c.fillRect(-r,-r,2*r,2*r);
  if(d.mode==='photo'&&photo){const aspectCorrection=(width/W)/(height/H);const logicalPhotoWidth=photo.naturalWidth/aspectCorrection;const scale=Math.max(2*inner/logicalPhotoWidth,2*inner/photo.naturalHeight)*d.zoom;const pw=logicalPhotoWidth*scale,ph=photo.naturalHeight*scale;const dx=Math.max(0,(pw-2*inner)/2),dy=Math.max(0,(ph-2*inner)/2);c.drawImage(photo,-pw/2+dx*d.offsetX/100,-ph/2+dy*d.offsetY/100,pw,ph);}
  else if(d.mode==='no-photo'){fit(c,'إِنَّا لِلَّهِ',0,-24,inner*1.6,36,theme.light?ink:g,'Arial, serif');fit(c,'وَإِنَّا إِلَيْهِ رَاجِعُونَ',0,25,inner*1.7,28,theme.light?ink:g,'Arial, serif');}
  else if(preview){fit(c,'FOTO',0,-10,inner*1.5,25,theme.light?ink:g);fit(c,'Almarhum / Almarhumah',0,20,inner*1.7,13,theme.light?ink:g);}
  c.restore();
  const nameInk=theme.kind===5?'#0b2451':ink;
  fit(c,d.event||'Mengenang wafatnya',x+300,521,490,21,nameInk,'Arial, sans-serif','normal');
  fit(c,d.gender?d.gender:'',x+300,550,465,22,nameInk,'Georgia, serif','italic');
  fit(c,d.name.trim()||(preview?'Nama Almarhum/Almarhumah':''),x+300,591,500,43,nameInk,'Georgia, serif','bold');
  fit(c,d.parent.trim(),x+300,635,475,26,ink,'Georgia, serif','italic');
  const dates=[d.birth.trim()?'Lahir : '+d.birth.trim():'',d.death.trim()?'Wafat : '+d.death.trim():''].filter(Boolean);
  if(dates.length){c.fillStyle=g;c.beginPath();const boxH=dates.length===2?63:40; if(typeof c.roundRect==='function')c.roundRect(x+105,665,390,boxH,12);else c.rect(x+105,665,390,boxH);c.fill();dates.forEach((v,i)=>fit(c,v,x+300,685+i*23,365,20,'#15252b','Arial, sans-serif','bold'));}
  line(c,x+300,755,220,g);
 }c.restore();
 }
}
