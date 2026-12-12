// Template 01 fixed master: no generated ornaments, background or title.
export type FixedYasinData={event:string;name:string;relation:'Bin'|'Binti'|'';parent:string;birth:string;death:string;prayer:string;photoMode:boolean;zoom:number;offsetX:number;offsetY:number};
export const defaultFixedPrayer='Dengan mengharapkan ridho dan rahmat dari Allah SWT, kami keluarga mengucapkan terima kasih atas segala doa yang Bapak/Ibu/Saudara/i berikan. Semoga Allah SWT melapangkan serta menerangi kubur beliau, melimpahkan rahmat dan kasih sayang-Nya, dan menempatkan beliau di surga-Nya. Aamiin Ya Rabbal Alamin.';
export const fixedInitial:FixedYasinData={event:'',name:'',relation:'Bin',parent:'',birth:'',death:'',prayer:'',photoMode:true,zoom:1,offsetX:0,offsetY:0};
export const MASTER_WIDTH=1536,MASTER_HEIGHT=1035;
export const masterAspect=MASTER_WIDTH/MASTER_HEIGHT;
export function fixedPixels(widthMm:number){return {width:Math.round(widthMm*300/25.4),height:Math.round(widthMm/masterAspect*300/25.4)};}
// Coordinates use half-resolution original artwork, not a redesigned 16:9 template.
function photoPath(c:CanvasRenderingContext2D){
 c.beginPath();c.moveTo(576,168);
 c.quadraticCurveTo(595,184,612,188);c.lineTo(612,193);c.lineTo(629,193);c.quadraticCurveTo(641,193,642,211);
 c.lineTo(642,221);c.lineTo(648,221);c.quadraticCurveTo(655,244,667,259);
 c.quadraticCurveTo(654,273,648,296);c.lineTo(642,296);c.lineTo(642,310);c.quadraticCurveTo(642,325,627,325);
 c.lineTo(612,325);c.lineTo(612,330);c.quadraticCurveTo(590,338,576,350);c.quadraticCurveTo(560,338,540,330);
 c.lineTo(540,325);c.lineTo(525,325);c.quadraticCurveTo(510,325,510,310);
 c.lineTo(510,296);c.lineTo(504,296);c.quadraticCurveTo(498,273,486,259);
 c.quadraticCurveTo(498,244,504,221);c.lineTo(510,221);c.lineTo(510,211);
 c.quadraticCurveTo(511,193,523,193);c.lineTo(540,193);c.lineTo(540,188);c.quadraticCurveTo(558,183,576,168);c.closePath();
}
// Only erase variable text zones. The surrounding source artwork is kept intact.
function patch(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,top:string,bottom:string){
 const g=c.createLinearGradient(x,y,x+w*.15,y+h);g.addColorStop(0,top);g.addColorStop(1,bottom);
 c.fillStyle=g;c.fillRect(x,y,w,h);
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
 const c=canvas.getContext('2d');if(!c)throw Error('Canvas tidak tersedia');
 canvas.width=width;canvas.height=height;c.setTransform(width/768,0,0,height/517.5,0,0);
 c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(master,0,0,768,517.5);
 // Replace the original placeholder inside the gold frame without covering its border.
 c.save();photoPath(c);c.clip();
 const bg=c.createRadialGradient(576,259,12,576,259,115);bg.addColorStop(0,'#075060');bg.addColorStop(1,'#00172d');c.fillStyle=bg;c.fillRect(480,164,192,192);
 if(data.photoMode&&photo){
  const w=182,h=184,scale=Math.max(w/photo.naturalWidth,h/photo.naturalHeight)*Math.max(1,data.zoom);
  const pw=photo.naturalWidth*scale,ph=photo.naturalHeight*scale;
  c.drawImage(photo,576-pw/2+Math.max(0,(pw-w)/2)*Math.max(-100,Math.min(100,data.offsetX))/100,259-ph/2+Math.max(0,(ph-h)/2)*Math.max(-100,Math.min(100,data.offsetY))/100,pw,ph);
 }else if(!data.photoMode){
  fit(c,'إِنَّا لِلَّهِ',576,245,145,25,'#f4d878','bold SIZEpx Arial');fit(c,'وَإِنَّا إِلَيْهِ رَاجِعُونَ',576,274,150,18,'#f4d878','bold SIZEpx Arial');
 }else if(preview){fit(c,'FOTO',576,259,140,27,'#fff','bold SIZEpx Arial');}
 c.restore();
 patch(c,467,359,220,19,'#174b3c','#153f34');
 patch(c,435,378,280,66,'#164438','#10382b');
 patch(c,481,451,192,41,'#dab367','#d9ae60');
 fit(c,eventText(data.event),576,368,217,13,'#fff','bold SIZEpx Arial',true);
 const name=data.name.trim()||(preview?'Nama yang meninggal':'');
 const parent=data.parent.trim()?[data.relation,data.parent.trim()].filter(Boolean).join(' '):'';
 const words=name.split(/\s+/);let split=-1;
 c.font='bold italic 29px Georgia, serif';
 if(c.measureText(name).width>315&&words.length>1){let best=Infinity;for(let i=1;i<words.length;i++){const a=c.measureText(words.slice(0,i).join(' ')).width,b=c.measureText(words.slice(i).join(' ')).width;if(Math.max(a,b)<best){best=Math.max(a,b);split=i;}}}
 if(split>0){fit(c,words.slice(0,split).join(' '),576,389,267,21,'#f4ef36','bold italic SIZEpx Georgia, serif',true);fit(c,words.slice(split).join(' '),576,407,267,21,'#f4ef36','bold italic SIZEpx Georgia, serif',true);}
 else fit(c,name,576,396,268,32,'#f4ef36','bold italic SIZEpx Georgia, serif',true);
 if(parent)fit(c,parent,576,427,260,27,'#fff','bold italic SIZEpx Georgia, serif',true);
 const dates=[data.birth.trim()?'Lahir '+data.birth.trim():'',data.death.trim()?'Wafat '+data.death.trim():''].filter(Boolean);
 if(preview&&!dates.length){dates.push('Lahir …','Wafat …');}
 dates.forEach((t,i)=>fit(c,t,576,dates.length===1?471:463+i*15,185,14,'#29170a','bold SIZEpx Arial'));

}
