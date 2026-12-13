import {z} from 'zod';
const ProviderSchema=z.object({id:z.string().min(1),name:z.string().min(1),source:z.enum(['LOCAL','EXTERNAL','SIMULATION']),version:z.string().min(1),capabilities:z.array(z.string()),operations:z.array(z.string()),timeoutMs:z.number().int().positive(),priceUsd:z.number().nonnegative(),healthy:z.boolean()});
export type Provider=z.infer<typeof ProviderSchema>;
export class ProviderCatalog {
 private providers=new Map<string,Provider>();
 register(provider:Provider){const parsed=ProviderSchema.parse(provider);this.providers.set(parsed.id,parsed);return parsed;}
 setHealth(id:string,healthy:boolean){const current=this.providers.get(id);if(!current)throw Error('PROVIDER_NOT_FOUND');this.providers.set(id,{...current,healthy});}
 eligible(capability:string){return [...this.providers.values()].filter(p=>p.healthy&&p.capabilities.includes(capability)).sort((a,b)=>a.priceUsd-b.priceUsd);}
 list(){return [...this.providers.values()].map(p=>({...p}));}
 ready(){return this.providers.size>0&&[...this.providers.values()].some(p=>p.healthy);}
}
export function defaultCatalog(){const c=new ProviderCatalog();c.register({id:'policy-verifier',name:'Policy Verifier',source:'LOCAL',version:'1.0.0',capabilities:['policy'],operations:['verify-policy'],timeoutMs:3000,priceUsd:.001,healthy:true});c.register({id:'evidence-fixture',name:'Evidence Fixture',source:'SIMULATION',version:'1.0.0',capabilities:['evidence'],operations:['collect-evidence'],timeoutMs:3000,priceUsd:.001,healthy:true});return c;}
