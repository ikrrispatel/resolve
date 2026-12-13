export type WorkflowJob<T>={id:string;run:(signal:AbortSignal)=>Promise<T>};
/** Bounded, fair in-process workers. The API requeues only checkpointed, pre-settlement jobs on restart. */
export class WorkflowScheduler {
 private active=0;private queue:WorkflowJob<unknown>[]=[];private stopped=false;
 constructor(private readonly concurrency=4){if(!Number.isInteger(concurrency)||concurrency<1)throw Error('INVALID_CONCURRENCY');}
 submit<T>(job:WorkflowJob<T>){if(this.stopped)return Promise.reject(Error('SCHEDULER_STOPPED'));return new Promise<T>((resolve,reject)=>{this.queue.push({...job,resolve,reject} as WorkflowJob<unknown>&{resolve:(v:unknown)=>void;reject:(e:unknown)=>void});this.pump();});}
 private pump(){while(!this.stopped&&this.active<this.concurrency&&this.queue.length){const job=this.queue.shift()! as WorkflowJob<unknown>&{resolve:(v:unknown)=>void;reject:(e:unknown)=>void};this.active++;const controller=new AbortController();job.run(controller.signal).then(job.resolve,job.reject).finally(()=>{this.active--;this.pump();});}}
 stop(){this.stopped=true;for(const job of this.queue.splice(0) as Array<WorkflowJob<unknown>&{reject:(e:unknown)=>void}>)job.reject(Error('SCHEDULER_STOPPED'));}
 get stats(){return {active:this.active,queued:this.queue.length,concurrency:this.concurrency};}
}
