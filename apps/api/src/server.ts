import {evidenceFixture,evidenceManifests} from '../../../packages/resolvers/evidenceFixtures';
import {existsSync} from 'node:fs';
import {runSellingAgent} from '../../../packages/agent-runtime/sellingAgent';
import {runBenchmark} from '../../../packages/benchmark/run';
if(existsSync('.env'))process.loadEnvFile('.env');
import express from 'express';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {sandboxGate} from '../../../packages/payments/gate';
import {SANDBOX_RPC,sandboxSigner} from '../../../packages/payments/sandbox';
import {X402FoundationAdapter} from '../../../packages/payments/x402Adapter';
import {ResolutionLadder} from '../../../packages/core/runtime';
import {EventStore} from '../../../packages/core/events';
import {WorkflowScheduler} from '../../../packages/core/scheduler';
import {defaultCatalog} from '../../../packages/resolvers/providerCatalog';
import {LocalSettlementAdapter} from '../../../packages/payments/localSettlement';
import {scenario,policyManifest} from '../../../packages/core/scenarios';
import {ResolutionContractSchema} from '../../../packages/core/schemas';
import {PolicyVerifierResolver} from '../../../packages/resolvers/policyVerifier';
import {pathToFileURL} from 'node:url';
export async function createServer(port=4310){
 const origin=`http://127.0.0.1:${port}`;const app=express();app.use(express.json({limit:'100kb'}));
 const events=new EventStore({directory:process.env.RESOLVE_DATA_DIR});const scheduler=new WorkflowScheduler(Number(process.env.RESOLVE_WORKERS??4));const catalog=defaultCatalog();const idempotentRuns=new Map<string,string>();for(const id of events.runs()){const key=events.read(id)?.[0]?.data.idempotencyKey;if(typeof key==='string')idempotentRuns.set(key,id);}
 const frontendOrigin=process.env.RESOLVE_FRONTEND_ORIGIN?new URL(process.env.RESOLVE_FRONTEND_ORIGIN).origin:undefined;
 if(frontendOrigin&&!/^https?:\/\//.test(frontendOrigin))throw Error('INVALID_FRONTEND_ORIGIN');
 const allowedOrigins=['http://localhost:3000','http://127.0.0.1:3000',...(frontendOrigin?[frontendOrigin]:[])];
 app.use((req,res,next)=>{if(req.headers.origin&&!allowedOrigins.includes(req.headers.origin)){res.status(403).json({error:'ORIGIN_DENIED'});return;}next();});
 const policyResolver=new PolicyVerifierResolver(origin);const payer=process.env.RESOLVE_EXTERNAL_SETTLEMENT==='1'?await sandboxSigner():undefined;if(payer)app.use(await sandboxGate());
 app.post('/paid/policy',async(req,res)=>{const parsed=ResolutionContractSchema.safeParse(req.body.contract);if(!parsed.success||parsed.data.success.kind!=='policy'){res.status(400).json({error:'INVALID_CONTRACT'});return;}res.json(await policyResolver.resolve(parsed.data));});
 app.post('/paid/evidence/:kind',(req,res)=>{const c=ResolutionContractSchema.safeParse(req.body.contract);if(!c.success||c.data.success.kind!=='evidence'||!['text','rich'].includes(req.params.kind)){res.status(400).json({error:'INVALID_CONTRACT'});return;}res.json(evidenceFixture(req.params.kind==='rich'));});
 const payment=process.env.RESOLVE_EXTERNAL_SETTLEMENT==='1'?new X402FoundationAdapter(payer!,SANDBOX_RPC,new Set([origin])):new LocalSettlementAdapter();const ladder=new ResolutionLadder(payment);
 const recover=()=>{for(const runId of events.runs()){const tape=events.read(runId)??[];if(tape.some(e=>e.type==='RECEIPT_ISSUED'||e.type==='ABSTAINED'||e.type==='AGENT_RESUMED'))continue;const settled=tape.some(e=>e.type==='PAYMENT_SETTLED');const parsedContract=ResolutionContractSchema.safeParse(tape.find(e=>e.type==='CONTRACT_CREATED')?.data.contract);if(settled||!parsedContract.success){events.emit(runId,'ABSTAINED',{reason:settled?'RECOVERY_PAYMENT_STATE_UNKNOWN':'RECOVERY_CONTRACT_MISSING'});continue;}const contract=parsedContract.data;const emit=(t:Parameters<typeof events.emit>[1],d:Record<string,unknown>)=>events.emit(runId,t,d);void scheduler.submit({id:runId,run:()=>ladder.resolve(contract,contract.success.kind==='evidence'?evidenceManifests(origin):[policyManifest(origin)],'sandbox',emit)}).catch(()=>events.emit(runId,'ABSTAINED',{reason:'RECOVERY_FAILED'}));}};
 recover();
 app.get('/api/health',(_q,r)=>r.json({ok:true,network:process.env.RESOLVE_EXTERNAL_SETTLEMENT==='1'?'sandbox':'local-double',payment:process.env.RESOLVE_EXTERNAL_SETTLEMENT==='1'?'x402 Foundation SVM':'local double (no external funds)',agentReady:!!process.env.OPENAI_API_KEY,catalogReady:catalog.ready(),workers:scheduler.stats}));
 app.get('/api/catalog',(_q,r)=>r.json({ready:catalog.ready(),providers:catalog.list()}));
 app.get('/api/benchmark',(_q,r)=>r.json(runBenchmark()));
 app.post('/api/runs',(req,res)=>{const parsed=z.object({scenario:z.enum(['policy','abstain','evidence']),agent:z.boolean().default(false),minimumPrice:z.number().min(1).max(100000).default(900),maxTotal:z.number().min(0).max(.05).default(.05)}).safeParse(req.body);if(!parsed.success){res.status(400).json({error:'INVALID_REQUEST'});return;}if(parsed.data.agent&&!process.env.OPENAI_API_KEY){res.status(412).json({error:'OPENAI_API_KEY_REQUIRED'});return;}const idempotencyKey=typeof req.headers['idempotency-key']==='string'?req.headers['idempotency-key']:undefined;if(idempotencyKey&&idempotentRuns.has(idempotencyKey)){res.status(202).json({runId:idempotentRuns.get(idempotencyKey),deduplicated:true});return;}const runId=randomUUID();events.create(runId);if(idempotencyKey)idempotentRuns.set(idempotencyKey,runId);const {exception,contract}=scenario(parsed.data.scenario,parsed.data.minimumPrice,parsed.data.maxTotal);events.emit(runId,'EXCEPTION_CREATED',{exceptionId:exception.id,type:exception.type,task:exception.task,idempotencyKey,mode:parsed.data.scenario==='evidence'?'SANDBOX_FIXTURE_ESCALATION':'SANDBOX_POLICY',agentRuntime:parsed.data.agent?'OpenAI Agents JS':'Not connected'});res.status(202).json({runId});const emit=(t:Parameters<typeof events.emit>[1],d:Record<string,unknown>)=>{events.emit(runId,t,d);};const resolve=()=>ladder.resolve(contract,parsed.data.scenario==='evidence'?evidenceManifests(origin):[policyManifest(origin)],'sandbox',emit);void scheduler.submit({id:runId,run:async()=>parsed.data.agent?runSellingAgent(contract,async()=>(await resolve()).receipt,emit):resolve()}).catch(()=>events.emit(runId,'ABSTAINED',{reason:'INTERNAL_FAILURE'}));});
 // nosemgrep: javascript.express.security.audit.xss.direct-response-write.direct-response-write -- SSE frames are JSON.stringify output, never HTML.
 app.get('/api/runs/:id/events',(req,res)=>{const tape=events.read(req.params.id);if(!tape){res.status(404).end();return;}res.set({'content-type':'text/event-stream','cache-control':'no-cache, no-transform','x-accel-buffering':'no','connection':'keep-alive'});res.flushHeaders();const frame=(event:unknown)=>Buffer.from(`data: ${JSON.stringify(event)}\n\n`);const parsedLast=Number(req.headers['last-event-id']??-1);const last=Number.isInteger(parsedLast)&&parsedLast>=-1?parsedLast:-1;for(const event of tape)if(event.sequence>last){res.write(`id: ${event.sequence}\n`);res.write(frame(event));}const unsubscribe=events.subscribe(req.params.id,e=>{res.write(`id: ${e.sequence}\n`);res.write(frame(e));});const ping=setInterval(()=>res.write(': keepalive\n\n'),15000);req.on('close',()=>{clearInterval(ping);unsubscribe();});});
 app.get('/api/runs/:id', (req,res)=>{const tape=events.read(req.params.id);if(!tape){res.status(404).json({error:'NOT_FOUND'});return;}res.json(tape);});
 app.post('/api/reset',(_q,r)=>{if(scheduler.stats.active>0||scheduler.stats.queued>0){r.status(409).json({error:'RUNS_IN_PROGRESS'});return;}events.reset();r.json({ok:true});});
 const server=app.listen(port,'127.0.0.1');await new Promise<void>((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject)});return {server,origin,events};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){createServer(Number(process.env.PORT??4310)).then(({origin})=>console.log(`Resolve API: ${origin} (${process.env.RESOLVE_EXTERNAL_SETTLEMENT==='1'?'SANDBOX x402':'LOCAL DOUBLE — no external funds'})`)).catch(()=>{console.error('API_START_FAILED');process.exitCode=1;});}
