const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),ts=require('typescript');
function load(f){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{module,exports:module.exports,URLSearchParams});return module.exports}
const g=load('lib/reset-guard.ts');
test('recognises reset links in both flows and nothing else',()=>{
  assert.ok(g.isRecoveryLink('#access_token=x&type=recovery',''));
  assert.ok(g.isRecoveryLink('','?code=abc'));
  assert.ok(g.isRecoveryLink('','?type=recovery'));
  assert.ok(!g.isRecoveryLink('',''));
  assert.ok(!g.isRecoveryLink('#access_token=x&type=magiclink',''));
});
test('same account may reset',()=>{assert.equal(g.resetBlockReason('a','a'),null)});
test('a different signed-in account is refused (the 29 Nov incident)',()=>{assert.equal(g.resetBlockReason('a','b'),'different_account')});
test('no recovery or signed out is refused with the expired-link message',()=>{
  assert.equal(g.resetBlockReason(null,'a'),'no_recovery');
  assert.equal(g.resetBlockReason('a',null),'no_recovery');
  assert.match(g.RESET_BLOCK_MESSAGE.no_recovery,/Request a new one/);
});
test('page checks the account right before updateUser and offers sign out',()=>{
  const f=fs.readFileSync('app/reset-password/page.tsx','utf8');
  const check=f.indexOf('resetBlockReason(recoveryUserRef.current'), update=f.indexOf('updateUser({ password })');
  assert.ok(check>0 && update>check,'guard runs before updateUser');
  assert.ok(f.includes('PASSWORD_RECOVERY'));
  assert.ok(f.includes('auth.signOut()'));
  assert.ok(f.includes('sessionStorage.removeItem(RECOVERY_USER_KEY)'));
  assert.equal((f.match(/updateUser\(/g)||[]).length,1,'single password update path');
});
test('entry points still send readers to /reset-password',()=>{
  assert.ok(fs.readFileSync('app/forgot-password/page.tsx','utf8').includes('/reset-password'));
  assert.ok(fs.readFileSync('app/settings/page.tsx','utf8').includes('/reset-password'));
});
