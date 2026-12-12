// Template 01 fixed master: no generated ornaments, background or title.
export type FixedYasinData={event:string;name:string;relation:'Bin'|'Binti'|'';parent:string;birth:string;death:string;prayer:string;photoMode:boolean;zoom:number;offsetX:number;offsetY:number};
export const defaultFixedPrayer='Dengan mengharapkan ridho dan rahmat dari Allah SWT, kami keluarga mengucapkan terima kasih atas segala doa yang Bapak/Ibu/Saudara/i berikan. Semoga Allah SWT melapangkan serta menerangi kubur beliau, melimpahkan rahmat dan kasih sayang-Nya, dan menempatkan beliau di surga-Nya. Aamiin Ya Rabbal Alamin.';
export const fixedInitial:FixedYasinData={event:'',name:'',relation:'Bin',parent:'',birth:'',death:'',prayer:defaultFixedPrayer,photoMode:true,zoom:1,offsetX:0,offsetY:0};
export const masterAspect=1672/941;
export function fixedPixels(widthMm:number){return {width:Math.round(widthMm*300/25.4),height:Math.round(widthMm/masterAspect*300/25.4)};}
function photoPath(c:CanvasRenderingContext2D){
 c.beginPath();c.moveTo(614,140);c.bezierCurveTo(603,148,589,154,577,155);c.lineTo(577,162);c.lineTo(560,162);c.quadraticCurveTo(545,162,545,177);c.lineTo(545,185);c.lineTo(539,185);c.quadraticCurveTo(534,203,525,214);c.quadraticCurveTo(536,227,539,238);c.lineTo(545,238);c.lineTo(545,251);c.quadraticCurveTo(545,263,562,263);c.lineTo(577,263);c.lineTo(577,271);c.quadraticCurveTo(598,276,614,286);c.quadraticCurveTo(631,276,650,271);c.lineTo(650,263);c.lineTo(665,263);c.quadraticCurveTo(680,263,680,250);c.lineTo(680,238);c.lineTo(687,238);c.quadraticCurveTo(694,225,703,214);c.quadraticCurveTo(693,202,687,185);c.lineTo(680,185);c.lineTo(680,176);c.quadraticCurveTo(680,162,665,162);c.lineTo(650,162);c.lineTo(650,155);c.quadraticCurveTo(630,150,614,140);c.closePath();
}
function fit(c:CanvasRenderingContext2D,t:string,x:number,y:number,w:number,size:number,color:string,style:string,shadow=false){
 if(!t)return;
 c.save();c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;
 for(;size>7;size--){c.font=style.replace('SIZE',String(size));if(c.measureText(t).width<=w)break;}
 if(shadow){c.shadowColor='#001a11';c.shadowBlur=2;c.shadowOffsetY=1;c.strokeStyle='#002719';c.lineWidth=1.2;c.lineJoin='round';c.strokeText(t,x,y,w);}
 c.fillText(t,x,y,w);c.restore();
}
function lines(c:CanvasRenderingContext2D,t:string,w:number){const arr:string[]=[];for(const para of t.split('\n')){let row='';for(const word of para.trim().split(/\s+/)){if(!word)continue;const next=row?row+' '+word:word;if(row&&c.measureText(next).width>w){arr.push(row);row=word;}else row=next;}if(row)arr.push(row);}return arr;}
function eventText(value:string){const t=value.trim();if(!t)return 'Mengenang wafatnya';if(/^\d+$/.test(t))return 'Mengenang '+t+' hari wafatnya';if(/^mengenang|^memperingati|^haul/i.test(t))return t;return 'Mengenang '+t;}
export function renderFixedYasin(canvas:HTMLCanvasElement,master:HTMLImageElement,data:FixedYasinData,photo:HTMLImageElement|null,width:number,height:number,preview=false){
 const c=canvas.getContext('2d');if(!c)throw Error('Canvas tidak tersedia');canvas.width=width;canvas.height=height;c.setTransform(width/824,0,0,height/464,0,0);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(master,0,0,824,464);
 if(data.photoMode&&photo){
  c.save();photoPath(c);c.clip();const w=180,h=150;const scale=Math.max(w/photo.naturalWidth,h/photo.naturalHeight)*data.zoom;const pw=photo.naturalWidth*scale,ph=photo.naturalHeight*scale;c.drawImage(photo,614-pw/2+Math.max(0,(pw-w)/2)*data.offsetX/100,213-ph/2+Math.max(0,(ph-h)/2)*data.offsetY/100,pw,ph);c.restore();
 }else if(!data.photoMode){
  fit(c,'إِنَّا لِلَّهِ',614,202,135,23,'#f4d878','bold SIZEpx Arial');fit(c,'وَإِنَّا إِلَيْهِ رَاجِعُونَ',614,225,140,16,'#f4d878','bold SIZEpx Arial');
 }else if(preview){fit(c,'FOTO',614,212,135,24,'#ffffff','bold SIZEpx Arial');}
 fit(c,eventText(data.event),614,302,235,13,'#fff','bold SIZEpx Arial',true);
 const name=data.name.trim()||(preview?'Nama yang meninggal':'');const parent=[data.relation,data.parent.trim()].filter(Boolean).join(' ');
 c.font='bold italic 26px Georgia, serif';
 const words=name.split(/\s+/);let split=-1;
 if(c.measureText(name).width>355&&words.length>1){let best=Infinity;for(let i=1;i<words.length;i++){const a=c.measureText(words.slice(0,i).join(' ')).width,b=c.measureText(words.slice(i).join(' ')).width;if(Math.max(a,b)<best){best=Math.max(a,b);split=i;}}}
 if(split>0){fit(c,words.slice(0,split).join(' '),614,319,266,21,'#fff300','bold italic SIZEpx Georgia, serif',true);fit(c,words.slice(split).join(' '),614,338,266,21,'#fff300','bold italic SIZEpx Georgia, serif',true);}
 else fit(c,name,614,327,275,34,'#fff300','bold italic SIZEpx Georgia, serif',true);
 if(data.parent.trim())fit(c,parent,614,356,255,28,'#fff','bold italic SIZEpx Georgia, serif',true);
 const dates=[data.birth.trim()?'Lahir '+data.birth.trim():'',data.death.trim()?'Wafat '+data.death.trim():''].filter(Boolean);
 if(preview&&!dates.length){dates.push('Lahir …','Wafat …');}
 dates.forEach((t,i)=>fit(c,t,617,dates.length===1?400:391+i*17,221,15,'#29170a','bold SIZEpx Arial'));
 if(data.prayer.trim()){let size=10.6,rows:string[]=[];for(;size>=7;size-=.3){c.font='bold '+size+'px Arial';rows=lines(c,data.prayer,281);if(rows.length*size*1.25<=82)break;}
 const lineH=size*1.25;rows.forEach((t,i)=>fit(c,t,210,333-(rows.length-1)*lineH/2+i*lineH,286,size,'#fff','bold SIZEpx Arial',true));}
}
