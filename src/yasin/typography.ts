export const memorialOptions=[
 ['7 hari','Mengenang 7 hari wafatnya'],
 ['40 hari','Mengenang 40 hari wafatnya'],
 ['100 hari','Mengenang 100 hari wafatnya'],
 ['1 tahun','Mengenang 1 tahun wafatnya'],
 ['2 tahun','Mengenang 2 tahun wafatnya'],
 ['1000 hari','Mengenang 1000 hari wafatnya'],
 ['Haul','Memperingati Haul'],
] as const;
type Face={family:string;weight:number;style?:string;fallback:string;local?:string[];web?:boolean;substitute?:string};
const faces:Record<string,Face>={
 'TimesNewRomanPS-BoldMT':{family:'Yasin Times Bold',weight:700,fallback:'"Tinos", Georgia, serif',local:['Times New Roman Bold','TimesNewRomanPS-BoldMT'],substitute:'Times New Roman'},
 'Lato-Black':{family:'Lato',weight:900,fallback:'Arial, sans-serif',web:true},
 'Humanist777BT-BlackItali':{family:'Yasin Humanist Black Italic',weight:900,style:'italic',fallback:'Arial, sans-serif',local:['Humanist 777 Black Italic BT','Humanist777BT-BlackItali'],substitute:'Lato'},
 'Lobster1.4':{family:'Lobster',weight:400,fallback:'Georgia, serif',web:true},
 'Poppins-Bold':{family:'Poppins',weight:700,fallback:'Arial, sans-serif',web:true},
 'Montserrat-Medium':{family:'Montserrat',weight:500,fallback:'Arial, sans-serif',web:true},
 'BerkshireSwash-Regular':{family:'Berkshire Swash',weight:400,fallback:'Georgia, serif',web:true},
 'BebasNeue-Regular':{family:'Bebas Neue',weight:400,fallback:'Impact, sans-serif',web:true},
 'HPSimplified-Regular':{family:'Yasin HP Regular',weight:400,fallback:'Arial, sans-serif',local:['HP Simplified','HPSimplified-Regular'],substitute:'Poppins'},
 'HPSimplified-Bold':{family:'Yasin HP Bold',weight:700,fallback:'Arial, sans-serif',local:['HP Simplified Bold','HPSimplified-Bold'],substitute:'Poppins'},
 'FuturaBT-Bold':{family:'Yasin Futura Bold',weight:700,fallback:'Arial, sans-serif',local:['Futura BT Bold','FuturaBT-Bold','Futura Bold'],substitute:'Poppins'},
 'RamadhanMubarok-Regular':{family:'Yasin Ramadhan Mubarok',weight:400,fallback:'Georgia, serif',local:['Ramadhan Mubarok','RamadhanMubarok-Regular'],substitute:'Berkshire Swash'},
 'Almalik-Regular':{family:'Yasin Almalik',weight:400,fallback:'Georgia, serif',local:['Almalik','Almalik-Regular'],substitute:'Berkshire Swash'},
 'MonotypeCorsiva':{family:'Yasin Corsiva',weight:400,fallback:'Georgia, serif',local:['Monotype Corsiva','MonotypeCorsiva'],substitute:'Lobster'},
};
export function canvasFont(name:string,size:number,available?:ReadonlySet<string>){
 const f=faces[name];if(!f)return '400 '+size+'px Arial, sans-serif';
 const family=f.local&&!available?.has(name)?f.substitute||f.family:f.family;
 return (f.style||'normal')+' '+f.weight+' '+size+'px "'+family+'", '+f.fallback;
}
const css='https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Berkshire+Swash&family=Lato:ital,wght@0,900;1,900&family=Lobster&family=Montserrat:wght@500&family=Poppins:wght@400;700&display=swap';
let loading:Promise<Set<string>>|undefined;
export function loadYasinFonts():Promise<Set<string>>{
 if(loading)return loading;
 loading=(async()=>{
  const available=new Set<string>();
  // Tinos is bundled with the app; load it explicitly before measuring text.
  try{await document.fonts.load('700 20px "Tinos"','ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789');}catch{}
  await new Promise<void>(resolve=>{
   const link=document.createElement('link');link.rel='stylesheet';link.href=css;
   const timer=window.setTimeout(resolve,9000);
   link.onload=link.onerror=()=>{clearTimeout(timer);resolve();};document.head.appendChild(link);
  });
  await Promise.all(Object.entries(faces).map(async([name,f])=>{
   try{
    if(f.local){
     const face=new FontFace(f.family,f.local.map(n=>'local("'+n+'")').join(', '),{weight:String(f.weight),style:f.style||'normal'});
     await face.load();document.fonts.add(face);available.add(name);
    }else{
     const loaded=await document.fonts.load(canvasFont(name,20), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789');
     if(loaded.length&&loaded.every(x=>x.status==='loaded'))available.add(name);
    }
   }catch{}
  }));
  return available;
 })();
 return loading;
}
export function missingFonts(names:string[],available:ReadonlySet<string>){return [...new Set(names)].filter(n=>!available.has(n));}
export function hasOriginalShadow(page:number,key:string,color:number){
 return (page<=9||(page>=25&&page<=31))&&['name','parent','event','prayer','honor'].includes(key)&&color>0xaaaaaa;
}
