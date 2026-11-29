import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Execute the actual pure helpers from the source, without booting React or
// connecting to a live wallet. Source parsing also catches syntax regressions.
function helper(path: string, name: string): any {
  const source = readFileSync(path,'utf8');
  const tree = ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true,path.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  const declaration = tree.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text===name);
  assert.ok(declaration, name+' missing');
  const js=ts.transpileModule(declaration.getText(tree).replace(/^export\s+/,''),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None},reportDiagnostics:true
  });
  assert.equal((js.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
  return vm.runInNewContext(js.outputText+'\n'+name,{});
}

test('modified TypeScript and TSX parse without syntax errors',()=>{
  for(const path of ['server.ts','src/App.tsx','src/components/ManualQrisPaymentModal.tsx','src/components/NotaJilidView.tsx','src/components/SewaTogaView.tsx','src/components/ToolViewerModal.tsx','src/journalConverter/App.tsx','src/storage/documents.ts','src/utils/deploymentBridge.ts']){
    const code=readFileSync(path,'utf8');
    const result=ts.transpileModule(code,{fileName:path,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true});
    const errors=(result.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error);
    assert.equal(errors.length,0,path+': '+errors.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')).join('; '));
  }
});

test('authoritative zero and malformed wallet values',()=>{
  const read=helper('src/App.tsx','readWalletBalance');
  assert.equal(read({balance:0,walletBalance:90000}),0);
  assert.equal(read({balance:5000}),5000);
  assert.equal(read({balance:{__academic_increment:5000}}),null);
  assert.equal(read({balance:-1}),null);
  assert.equal(read({balance:Infinity}),null);
  assert.equal(read({balance:'1000'}),null);
});

test('reservation cannot become an unrelated quota completion',()=>{
  const resolve=helper('src/App.tsx','resolveLink7HoldId');
  const id='12345678-1234-1234-1234-123456789012';
  assert.equal(resolve('art-7','sess-art-7-'+id,null,'a'),id);
  assert.equal(resolve('art-7','sess-art-7-12345',null,'a'),null);
  assert.equal(resolve('plag-2','sess-art-7-'+id,null,'a'),null);
  assert.throws(()=>resolve('art-7','sess-art-7-12345',{uid:'a',id},'a'));
});

test('Word source requires complete ZIP confirmation',()=>{
  const allow=helper('src/journalConverter/App.tsx','canConfirmDownload');
  assert.equal(allow('Artikel.docx','Paket.zip',true),false);
  assert.equal(allow('Paket.zip','Paket.zip',true),true);
  assert.equal(allow('Artikel.docx',undefined,false),true);
  assert.equal(allow('',undefined,false),false);
});

test('private paths bypass the old cache',()=>{
  const canonical=helper('src/storage/documents.ts','isCanonicalAcademicPath');
  for(const path of ['users/a/data/wallet','transactions','settings/prices','auth_accounts/a','wallets_by_email/a'])assert.equal(canonical(path),true,path);
  for(const path of ['posts/x','daily_stats/x','users2/x',''])assert.equal(canonical(path),false,path);
});

test('admin requests distinguish public GET from protected DELETE',()=>{
  const admin=helper('src/utils/deploymentBridge.ts','isAdminPath');
  assert.equal(admin('/API/EXPORT-CODE/','GET'),true);
  assert.equal(admin('/api/agc/posts/1','GET'),false);
  assert.equal(admin('/api/agc/posts/1','DELETE'),true);
  assert.equal(admin('/api/health','GET'),false);
});
