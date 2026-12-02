import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('AGC has no startup timer, scheduled generator, or AI generation path',()=>{
 const s=read('server.ts');
 assert.doesNotMatch(s,/setupAgcDailyAutoPoster|generateDailyAgcViralPosts|getProceduralDailyArticles/);
 const route=s.slice(s.indexOf("app.post('/api/agc/generate-daily'"),s.indexOf('// AGC API: Increment view count'));
 assert.match(route,/status\(410\)/);
 assert.match(route,/AGC_DISABLED/);
 assert.doesNotMatch(route,/getAI\(|callGemini|saveDiskAgcPosts/);
 const status=s.slice(s.indexOf("app.get('/api/agc/status'"),s.indexOf('// Retired endpoint'));
 assert.match(status,/active: false/);
 assert.match(s,/app.get\('\/api\/agc\/posts'/);
});
test('client has no active generation path or fallback',()=>{
 const s=read('src/utils/agcService.ts');
 const fn=s.slice(s.indexOf('export async function generateDailyAgcPosts'),s.indexOf('// Record view for AGC post'));
 assert.match(fn,/success: false/);
 assert.doesNotMatch(fn,/fetch\(|generateSyntheticTrendingPosts\(|saveLocalAgcPosts\(/);
 const view=read('src/components/AgcBlogView.tsx');
 assert.doesNotMatch(view,/handleInstantGenerate|setIsAutoPostModalOpen|AGC ACTIVE/);
 assert.match(view,/AGC NONAKTIF/);
 assert.doesNotMatch(read('src/components/AgcAutoPostModal.tsx'),/generateDailyAgcPosts|fetch\(/);
});
