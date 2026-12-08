import { afterEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, readFile, rm, writeFile, symlink } from 'node:fs/promises';
import path from 'node:path';
import { runCli } from '../../src/cli/run.js';
const roots:string[]=[];
async function fixture() {
 const parent=path.resolve('work/tests');await mkdir(parent,{recursive:true});
 const dir=await mkdtemp(path.join(parent,'cli-'));roots.push(dir);return dir;
}
async function run(args:string[],dir:string) {
 let stdout='',stderr=''; const code=await runCli(args,dir,{stdout:s=>{stdout+=s;},stderr:s=>{stderr+=s;}});
 return {code,stdout,stderr};
}
afterEach(async()=>{for(const dir of roots.splice(0))await rm(dir,{recursive:true,force:true});});
describe('CLI integration',()=>{
 it('provides help, version and documented rules',async()=>{
  const dir=await fixture();
  expect((await run([],dir)).stdout).toContain('Usage:');
  expect((await run(['--help'],dir)).code).toBe(0);
  expect((await run(['--version'],dir)).stdout.trim()).toBe('0.7.0');
  const rules=await run(['rules'],dir);expect(rules.code).toBe(0);expect(rules.stdout).toContain('gh.email.list');expect(rules.stdout).toContain('https://docs.github.com/');
 });
 it('initializes exclusively and rejects command/options errors',async()=>{
  const dir=await fixture();expect((await run(['init'],dir)).code).toBe(0);
  const before=await readFile(path.join(dir,'scopetrace.config.json'),'utf8');
  expect((await run(['init'],dir)).code).toBe(2);expect(await readFile(path.join(dir,'scopetrace.config.json'),'utf8')).toBe(before);
  for(const args of [['unknown'],['scan','extra'],['init','--format','json'],['init','--fail-on-unknown'],['rules','--fail-on-unknown'],['scan','--format','csv'],['scan','--fail-on','fatal'],['scan','--unknown=SENTINEL']]){
   const result=await run(args,dir);expect(result.code).toBe(2);expect(result.stdout).toBe('');expect(result.stderr).not.toContain('SENTINEL');
  }
 });
 it('scans the committed fixture with accurate exit codes and clean JSON',async()=>{
  const dir=path.resolve('tests/fixtures/basic');
  const result=await run(['scan','--format','json','--fail-on','high'],dir);
  expect(result.code).toBe(1);expect(result.stderr).toBe('');
  const report=JSON.parse(result.stdout);
  expect(report.schemaVersion).toBe('1.0.0');expect(report.operations).toHaveLength(3);
  expect(report.findings.some((f:{category:string})=>f.category==='insufficient')).toBe(true);
  expect((await run(['scan'],dir)).code).toBe(0);
 });
 it('rejects an explicit empty severity threshold for scan and compare',async()=>{
  const dir=path.resolve('tests/fixtures/basic');
  for(const args of [['scan'],['compare','--base','HEAD']]){
   const result=await run([...args,'--fail-on='],dir);
   expect(result.code).toBe(2);
   expect(result.stdout).toBe('');
   expect(result.stderr).toContain('Invalid --fail-on severity.');
  }
 });
 it('gates unknown findings even after a complete scan and preserves the report',async()=>{
  const dir=await fixture();
  await writeFile(path.join(dir,'scopetrace.config.json'),JSON.stringify({provider:'github-app',tokenType:'installation',declaredPermissions:{}}));
  await writeFile(path.join(dir,'app.ts'),"fetch('https://api.github.com/repos/example/sample');");
  const args=['scan','--format','json','--fail-on','info'];
  const baseline=await run(args,dir);
  expect(baseline.code).toBe(0);
  const report=JSON.parse(baseline.stdout);
  expect(report.analysis.complete).toBe(true);
  expect(report.findings).toEqual([expect.objectContaining({category:'unknown'})]);
  expect(await run([...args,'--fail-on-unknown'],dir)).toEqual({code:1,stdout:baseline.stdout,stderr:''});
 });
 it('gates an empty scan and writes the report before returning exit code 1',async()=>{
  const dir=await fixture();
  await writeFile(path.join(dir,'scopetrace.config.json'),JSON.stringify({provider:'github-oauth',declaredScopes:[]}));
  expect((await run(['scan'],dir)).code).toBe(0);
  const args=['scan','--fail-on-unknown','--format','json','--output','report.json'];
  expect(await run(args,dir)).toEqual({code:1,stdout:'',stderr:''});
  const report=JSON.parse(await readFile(path.join(dir,'report.json'),'utf8'));
  expect(report.analysis).toMatchObject({complete:false,notices:[{code:'no-files'}]});
  expect((await run(args,dir)).code).toBe(2);
 });
 it('keeps insufficiency thresholds independent from unknown review',async()=>{
  const dir=await fixture();
  await writeFile(path.join(dir,'scopetrace.config.json'),JSON.stringify({provider:'github-oauth',declaredScopes:['workflow']}));
  await writeFile(path.join(dir,'app.ts'),"fetch('https://api.github.com/user/emails');");
  const args=['scan','--format','json','--fail-on-unknown'];
  const result=await run(args,dir);
  expect(result.code).toBe(0);
  const report=JSON.parse(result.stdout);
  expect(report.analysis.complete).toBe(true);
  expect(report.findings.map((f:{category:string})=>f.category).sort()).toEqual(['insufficient','possibly_excessive']);
  expect(await run([...args,'--fail-on','medium'],dir)).toEqual({code:1,stdout:result.stdout,stderr:''});
 });
 it('supports a custom config and exclusive JSON/Markdown export',async()=>{
  const dir=await fixture();
  await writeFile(path.join(dir,'custom.json'),JSON.stringify({provider:'github-oauth',declaredScopes:[],include:['*.ts']}));
  await writeFile(path.join(dir,'app.ts'),"fetch('https://api.github.com/user/emails');");
  const args=['scan','--config','custom.json','--format','json','--output','report.json'];
  expect(await run(args,dir)).toEqual({code:0,stdout:'',stderr:''});
  expect(JSON.parse(await readFile(path.join(dir,'report.json'),'utf8')).operations).toHaveLength(1);
  expect((await run(args,dir)).code).toBe(2);
  expect((await run(['scan','--config','custom.json','--format','markdown','--output','report.md'],dir)).code).toBe(0);
  expect(await readFile(path.join(dir,'report.md'),'utf8')).toContain('# ScopeTrace report');
 });
 it('allows only one of two concurrent exports to create the same output',async()=>{
  const dir=await fixture();
  await writeFile(path.join(dir,'scopetrace.config.json'),JSON.stringify({provider:'github-oauth',declaredScopes:[]}));
  const results=await Promise.all([run(['scan','--output','report.json','--format','json'],dir),run(['scan','--output','report.json','--format','json'],dir)]);
  expect(results.map(r=>r.code).sort()).toEqual([0,2]);
  expect(results.find(r=>r.code===2)?.stderr).toContain('already exists');
  expect(JSON.parse(await readFile(path.join(dir,'report.json'),'utf8')).provider).toBe('github-oauth');
 });
 it('reports missing or malformed configuration without leaking snippets',async()=>{
  const dir=await fixture();
  expect((await run(['scan'],dir)).code).toBe(2);
  await writeFile(path.join(dir,'scopetrace.config.json'),'{"SENTINEL":');
  const result=await run(['scan'],dir);expect(result.code).toBe(2);expect(result.stderr).not.toContain('SENTINEL');
 });
 it('rejects output through a directory junction',async()=>{
  const dir=await fixture(),external=await fixture();
  await writeFile(path.join(dir,'scopetrace.config.json'),JSON.stringify({provider:'github-oauth',declaredScopes:[]}));
  await symlink(external,path.join(dir,'link'),'junction');
  const result=await run(['scan','--output','link/out.json'],dir);expect(result.code).toBe(2);expect(result.stderr).toContain('symbolic link');
 });
 it('initializes and lists an explicit GitHub App provider',async()=>{
  const dir=await fixture();
  expect((await run(['init','--provider','github-app'],dir)).code).toBe(0);
  const config=JSON.parse(await readFile(path.join(dir,'scopetrace.config.json'),'utf8'));
  expect(config.provider).toBe('github-app');expect(config.tokenType).toBe('installation');
  expect(config).not.toHaveProperty('declaredScopes');
  const rules=await run(['rules','--provider','github-app'],dir);
  expect(rules.code).toBe(0);expect(rules.stdout).toContain('gha.issues.create');expect(rules.stdout).toContain('"level":"write"');
 });
 it('rejects provider typos and scan-time model overrides',async()=>{
  const dir=await fixture();
  for(const args of [['init','--provider','unknown'],['rules','--provider','fine-grained-pat'],['scan','--provider','github-app']]){
   expect((await run(args,dir)).code).toBe(2);
  }
 });
 it('scans Apps with level evidence, confidence gates and both export reporters',async()=>{
  const dir=path.resolve('tests/fixtures/github-app');
  const result=await run(['scan','--format','json','--fail-on','high'],dir);
  expect(result.code).toBe(1);expect(result.stderr).toBe('');
  const report=JSON.parse(result.stdout);
  expect(report.provider).toBe('github-app');expect(report.schemaVersion).toBe('2.0.0');
  expect(report.operations).toHaveLength(2);
  expect(report.operations[1].location).toMatchObject({ file: 'src/app.ts', line: 3 });
  expect(report.findings.some((f:{category:string,declaredLevel:string,requiredLevel:string})=>f.category==='insufficient'&&f.declaredLevel==='read'&&f.requiredLevel==='write')).toBe(true);
  expect(report.findings.some((f:{suggestedLevel?:string})=>f.suggestedLevel==='read')).toBe(true);
  expect((await run(['scan','--format','markdown'],dir)).stdout).toContain('Provider: github-app');
  expect((await run(['scan'],dir)).code).toBe(0);
 });
 it('sanitizes invalid permission-key errors rather than echoing names',async()=>{
  const dir=await fixture();
  await writeFile(path.join(dir,'scopetrace.config.json'),JSON.stringify({provider:'github-app',tokenType:'user',declaredPermissions:{account:{SENTINEL:'write'}}}));
  const result=await run(['scan'],dir);expect(result.code).toBe(2);expect(result.stderr).not.toContain('SENTINEL');
 });

 it('initializes and lists Google OAuth independently from GitHub models',async()=>{
  const dir=await fixture();
  expect((await run(['init','--provider','google-oauth'],dir)).code).toBe(0);
  const config=JSON.parse(await readFile(path.join(dir,'scopetrace.config.json'),'utf8'));
  expect(config.provider).toBe('google-oauth');expect(config.declaredScopes).toEqual([]);
  expect(config).not.toHaveProperty('declaredPermissions');expect(config).not.toHaveProperty('tokenType');
  const rules=await run(['rules','--provider','google-oauth'],dir);
  expect(rules.code).toBe(0);expect(rules.stdout).toContain('google.gmail.users.messages.send');
  expect(rules.stdout).toContain('restricted');expect(rules.stdout).toContain('Scope classifications:');
 });
 it('scans Gmail, Drive and Calendar with deficiencies, scope review and honest unknowns',async()=>{
  const dir=path.resolve('tests/fixtures/google-oauth');
  const result=await run(['scan','--format','json','--fail-on','high'],dir);
  expect(result.code).toBe(1);expect(result.stderr).toBe('');
  const report=JSON.parse(result.stdout);
  expect(report.schemaVersion).toBe('3.0.0');expect(report.provider).toBe('google-oauth');expect(report.operations).toHaveLength(3);
  expect(report.findings.some((f:{category:string})=>f.category==='insufficient')).toBe(true);
  expect(report.findings.some((f:{suggestedScopes?:string[]})=>f.suggestedScopes?.includes('https://www.googleapis.com/auth/gmail.send'))).toBe(true);
  expect(report.findings.some((f:{operation?:{endpoint:string},category:string})=>f.operation?.endpoint.startsWith('/drive/')&&f.category==='unknown')).toBe(true);
  expect((await run(['scan','--format','markdown'],dir)).stdout).toContain('## Scope classifications');
  expect((await run(['scan'],dir)).code).toBe(0);
 });
 it('exports Google JSON exclusively and sanitizes invalid scope config errors',async()=>{
  const dir=await fixture();
  await writeFile(path.join(dir,'config.json'),JSON.stringify({provider:'google-oauth',declaredScopes:['https://www.googleapis.com/auth/gmail.send'],include:['*.ts']}));
  await writeFile(path.join(dir,'app.ts'),"fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',body:'SENTINEL'});");
  const args=['scan','--config','config.json','--format','json','--output','google.json'];
  expect((await run(args,dir)).code).toBe(0);expect((await run(args,dir)).code).toBe(2);
  expect(await readFile(path.join(dir,'google.json'),'utf8')).not.toContain('SENTINEL');
  await writeFile(path.join(dir,'config.json'),JSON.stringify({provider:'google-oauth',declaredScopes:['SENTINEL']}));
  const invalid=await run(['scan','--config','config.json'],dir);
  expect(invalid.code).toBe(2);expect(invalid.stderr).not.toContain('SENTINEL');
 });

});
