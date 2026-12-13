import {createHash,randomUUID} from 'node:crypto';
import {appendFileSync,closeSync,existsSync,fsyncSync,mkdirSync,openSync,readFileSync,renameSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {EventEmitter} from 'node:events';
import {ResolveEventSchema,type ResolveEvent} from './schemas';
export type EventStoreOptions={directory?:string};
export class EventStore {
 private tapes=new Map<string,ResolveEvent[]>();private bus=new EventEmitter();private readonly directory:string;private readonly logPath:string;
 constructor(options:EventStoreOptions={}){this.directory=options.directory??join(process.cwd(),'.resolve-data');this.logPath=join(this.directory,'events.jsonl');this.load();}
 private load(){if(!existsSync(this.logPath))return;for(const line of readFileSync(this.logPath,'utf8').split('\n').filter(Boolean)){const event=ResolveEventSchema.parse(JSON.parse(line));const tape=this.tapes.get(event.runId)??[];if(event.sequence!==tape.length)throw Error('EVENT_SEQUENCE_CORRUPTED');tape.push(event);this.tapes.set(event.runId,tape);}}
 create(runId:string){if(this.tapes.has(runId))throw Error('DUPLICATE_RUN');mkdirSync(this.directory,{recursive:true});this.tapes.set(runId,[]);}
 emit(runId:string,type:ResolveEvent['type'],data:Record<string,unknown>,expectedSequence?:number){const tape=this.tapes.get(runId);if(!tape)throw Error('RUN_NOT_FOUND');if(expectedSequence!==undefined&&expectedSequence!==tape.length)throw Error('CONCURRENT_MODIFICATION');const e=ResolveEventSchema.parse({id:randomUUID(),runId,sequence:tape.length,type,at:new Date().toISOString(),data});mkdirSync(this.directory,{recursive:true});const fd=openSync(this.logPath,'a',0o600);try{appendFileSync(fd,JSON.stringify(e)+'\n');fsyncSync(fd);}finally{closeSync(fd);}tape.push(e);this.bus.emit(runId,e);return e;}
 read(runId:string){const tape=this.tapes.get(runId);return tape?structuredClone(tape):undefined;}
 runs(){return [...this.tapes.keys()];}
 subscribe(runId:string,listener:(e:ResolveEvent)=>void){this.bus.on(runId,listener);return ()=>this.bus.off(runId,listener);}
 reset(){this.tapes.clear();if(existsSync(this.logPath))renameSync(this.logPath,`${this.logPath}.${Date.now()}.archive`);}
}
