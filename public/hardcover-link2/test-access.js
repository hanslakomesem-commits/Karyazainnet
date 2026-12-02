const KEY='link2-test-access-token';
export function testToken(){
 let token=sessionStorage.getItem(KEY);
 if(!token){token=window.prompt('Masukkan LINK2_TEST_TOKEN yang Anda tetapkan di Secrets (bukan API key Gemini).');if(!token)throw Error('Token uji diperlukan.');sessionStorage.setItem(KEY,token);}
 return token;
}
export function resetTestToken(){sessionStorage.removeItem(KEY);}
