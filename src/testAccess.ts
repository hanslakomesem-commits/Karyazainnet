let token='';
export function setTestToken(value:string){token=value;}
export function testToken(){if(!token)throw Error('Masukkan token pengujian pada bagian atas aplikasi.');return token;}
export function installTestFetch(){
 const original=globalThis.fetch.bind(globalThis);
 globalThis.fetch=(input:RequestInfo|URL,init?:RequestInit)=>{
  const url=new URL(input instanceof Request?input.url:String(input),location.href);
  if(url.origin!==location.origin||!url.pathname.startsWith('/api/'))return original(input,init);
  const headers=new Headers(init?.headers||(input instanceof Request?input.headers:undefined));
  headers.set('Authorization','Bearer '+testToken());
  return original(input,{...init,headers});
 };
}
