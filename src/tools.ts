import { ToolError } from './errors.ts';
import { Ajv } from 'ajv';
import { amount } from './budget.ts';
import { MemoryQuoteStore } from './state.ts';
import type { QuoteStore,Spend } from './state.ts';
import { canonical,requestKey } from './identity.ts';
import { ReachDogClient } from './client.ts';
import params from './parameters.json' with {type:'json'};
import schemas from './schemas.json' with {type:'json'};
import type { CatalogStatus,CatalogRequest,ContentRequest,TitleRequest,ResearchRequest } from './api-types.ts';

const obj=(properties:object,required:string[]=[])=>({type:'object' as const,properties,required,additionalProperties:false});
const string={type:'string',minLength:1}, confirm={type:'boolean'}, label={type:'string'};
const single={
 enrich_title:['title_match','TitleRequest','MATCH','title'],
 research_market:['market_research','ResearchRequest','RESEARCH','research'],
 generate_content:['content_generation','ContentRequest','CONTENT','content']
} as const;
const controls={confirm,run_label:label};
// Every tool carries a title and explicit annotations; the Claude and ChatGPT directories require them.
// Tools that can spend Reach Dog tokens are marked destructive (irreversible
// transaction). They spend only when called with confirm=true, within the account's
// spending limit (the daily limit on the hosted connector); a client that supports
// approval prompts asks the user first.
const read={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
const spend={readOnlyHint:false,destructiveHint:true,idempotentHint:false,openWorldHint:false};
const runs:Record<keyof typeof single,[string,string]>={
 enrich_title:['Enrich a product title','Match one product title to Reach Dog data and return the requested parameters (for example keywords, attributes or buyer questions).'],
 research_market:['Research a market','Return market research for a product type, category or brand, such as demand, keywords and buyer questions. For one specific product, run enrich_title first and pass its result_id as subject {type: "title_result", id: result_id}.'],
 generate_content:['Generate product content','Generate content for one product, such as descriptions or social copy, grounded in Reach Dog data. It needs a source the account already owns: run enrich_title first and pass its result_id as source.subject {type: "title_result", id: result_id}, or use a catalog group. A product name alone is refused.']
};
const runNote=' Without confirm it only returns a preview with the token cost and spends nothing. With confirm=true it runs this exact body and spends tokens from the account, within the daily limit set when the account was connected (a local install uses its session cap instead); a client that supports approval prompts asks the user first.';
const tools=[
 {name:'get_usage',title:'Get account usage',description:'Read the signed-in account\'s token balance, usage and current unit price. Use before running paid requests. Changes nothing.',inputSchema:obj({}),annotations:{title:'Get account usage',...read}},
 {name:'list_parameters',title:'List parameters',description:'List the parameters each Reach Dog request can return, grouped by endpoint. Use to choose parameters before estimate_cost or a run. Changes nothing.',inputSchema:obj({}),annotations:{title:'List parameters',...read}},
 {name:'estimate_cost',title:'Estimate cost',description:'Estimate the token cost of one title, research or content request for the given parameters. Changes nothing and spends nothing.',inputSchema:obj({parameters:{type:'array',items:string,minItems:1,uniqueItems:true}},['parameters']),annotations:{title:'Estimate cost',...read}},
 ...Object.entries(single).map(([name,[,schema]])=>{const [title,what]=runs[name as keyof typeof single];
  return {name,title,description:what+runNote,inputSchema:obj({body:schemas[schema],...controls},['body']),annotations:{title,...spend}};}),
 {name:'enrich_catalog',title:'Enrich a catalog',description:'Enrich a whole product catalog in one batch. Call with body to get a quote; nothing is spent. To run it, call again with the quote\'s batch_id, acceptance and confirm=true; the quote is accepted and its tokens are spent, within the daily limit set when the account was connected (a local install uses its session cap instead); a client that supports approval prompts asks the user first. Track progress with get_catalog_status.',inputSchema:obj({body:schemas.CatalogRequest,batch_id:string,acceptance:string,...controls}),annotations:{title:'Enrich a catalog',...spend}},
 {name:'get_catalog_status',title:'Get catalog status',description:'Read the current status of a catalog batch and its settled results. Changes nothing.',inputSchema:obj({batch_id:string},['batch_id']),annotations:{title:'Get catalog status',...read}}
];
export {tools};
const ajv=new Ajv({strict:false});
const validators=new Map(tools.map(t=>[t.name,ajv.compile(t.inputSchema)]));
type Input={body?:any;parameters?:string[];confirm?:boolean;run_label?:string;batch_id?:string;acceptance?:string};
type Approval=(message:string)=>Promise<'accepted'|'declined'|'unsupported'>;
export class Session {
  private catalogBusy = new Set<string>();
  private async onBatch<T>(id:string, run:()=>Promise<T>) {
    if(this.catalogBusy.has(id)) throw new ToolError('Batch operation in progress; resume with get_catalog_status');
    this.catalogBusy.add(id);
    try {return await run();} finally {this.catalogBusy.delete(id);}
  }
  constructor(private client:ReachDogClient,private host:string,private account:string,private budget:Spend,
    private approve:Approval,private waitMs=120000,private quotes:QuoteStore=new MemoryQuoteStore()){}
  private async mode(confirm:boolean|undefined,details:object){
    if (!confirm) return 'preview';
    const action=await this.approve(JSON.stringify(details));
    if(action==='accepted')return 'approved by user';
    if(action==='unsupported' && this.budget.limit!==undefined)return 'within pre-approved session cap';
    return action==='declined'?'declined':'preview';
  }
  async call(name:string,a:Input={}){
    const check=validators.get(name);
    if(!check||!check(a))throw new ToolError('Invalid '+name+' input: '+ajv.errorsText(check?.errors));
    if(name==='list_parameters')return params;
    if(name==='get_usage')return (await this.client.usage()).body;
    if(name==='get_catalog_status')return this.onBatch(a.batch_id!,()=>this.status(a.batch_id!));
    if(name==='enrich_catalog')return a.batch_id ? this.onBatch(a.batch_id,()=>this.catalog(name,a)) : this.catalog(name,a);
    const op=single[name as keyof typeof single];
    const requested=a.parameters??a.body.parameters;
    const names=requested.map((x:string|number)=>typeof x==='number'?params.REGISTER[String(x) as keyof typeof params.REGISTER]:x);
    const allowed:string[]=op?params[op[2]]:[...params.MATCH,...params.RESEARCH,...params.CONTENT];
    if(new Set(names).size!==names.length||names.some((p:string)=>!allowed.includes(p))) throw new ToolError('Invalid parameter selection');
    if(op?.[2]==='CONTENT')for(const [p,channels] of Object.entries(params.CHANNELS))
      if(names.includes(p)&&!channels.some(c=>a.body.channels.includes(c)))throw new ToolError('Incompatible channels for '+p);
    // The live API refuses any title request carrying `channel` while its
    // input-types mode is off/shadow (422 "The channel field is not available
    // yet"). Refuse it here too, so the free preview and the paid run agree
    // instead of failing after the user approves the spend. Drop this guard
    // when the API activates input-types.
    if(op?.[0]==='title_match'&&a.body.channel!=null)
      throw new ToolError('The channel field is not available yet on the Reach Dog API; omit it.');
    const price=(await this.client.usage()).body.parameter_price;
    if(typeof price!=='number'||!Number.isFinite(price)||price<0)throw new ToolError('no price available for this account');
    const estimate={estimated_tokens:amount(names.length*price),basis:'estimate, not a locked quote'};
    if(!op)return estimate;
    const key=requestKey(this.host,this.account,op[0],a.body,a.run_label);
    const approval=await this.mode(a.confirm,{operation:name,body:a.body,...estimate});
    if(approval==='preview'||approval==='declined')return {...estimate,approval};
    return this.budget.runPaidPost(key,estimate.estimated_tokens,async()=>{
      const response=await this.client[op[3]](a.body as TitleRequest & ResearchRequest & ContentRequest,key);
      const state=response.headers.get('x-charge-state'), value=response.headers.get('x-charged-tokens');
      const charged=state==='settled'&&value!==null&&/^\d+$/.test(value)?Number(value):null;
      if(charged!==null)await this.budget.settle(key,charged);
      // The title API returns the saved result's id only in a header; content and research
      // need it as subject {type:'title_result', id}, so hand it to the assistant.
      const id=op[0]==='title_match'?response.headers.get('x-result-id'):null;
      const result_id=id!==null&&/^[A-Za-z0-9_-]{1,200}$/.test(id)?id:undefined;
      return {approval,charge_state:state,charged_tokens:charged,...(result_id?{result_id}:{}),result:response.body};
    });
  }
  private async display(s:CatalogStatus){
    const {quote,acceptance}=s.billing;
    if(typeof acceptance!=='string'||!quote)throw new ToolError('Missing quote binding');
    await this.quotes.setQuote(s.id,canonical({quote,acceptance}));
    return {batch_id:s.id,status:s.status,quote,acceptance,expires_at:s.expires_at,approval:'preview'};
  }
  private async catalog(name:string,a:Input){
    if(a.body){
      if(name!=='enrich_catalog'||a.confirm||a.batch_id||a.acceptance)throw new ToolError('Submit body alone to preview a quote');
      if(a.body.parameters.some((p:string)=>!params.CATALOG.includes(p)))throw new ToolError('Unsupported catalog output');
      const key=requestKey(this.host,this.account,'catalog',a.body,a.run_label);
      const s=(await this.client.submit(a.body as CatalogRequest,key)).body;
      return s.status==='awaiting_acceptance'?await this.display(s):this.onBatch(s.id,()=>this.status(s.id));
    }
    if(!a.batch_id)throw new ToolError('Missing batch_id');
    const s=(await this.client.status(a.batch_id)).body;
    const {quote,acceptance}=s.billing;
    const binding=canonical({quote,acceptance});
    if(s.status!=='awaiting_acceptance')return this.status(s.id);
    if(a.acceptance!==acceptance||await this.quotes.getQuote(s.id)!==binding)return await this.display(s);
    const cost=amount((quote as {amount?:number})?.amount);
    const approval=await this.mode(a.confirm,{operation:name,batch_id:s.id,quote});
    if(approval==='preview'||approval==='declined')return {...await this.display(s),approval};
    await this.budget.runPaidPost(s.id,cost,async()=>{
      await this.quotes.setAccepted(s.id,binding);
      await this.client.accept(s.id,String(acceptance));
    });
    return {approval,quote,...await this.status(s.id)};
  }
  private retryable(s:CatalogStatus){return s.billing.state==='refused' && ['insufficient_credits','wallet_frozen'].includes(String(s.error?.code));}
  private async status(id:string){
    const deadline=Date.now()+this.waitMs;
    for(;;){
      const s=(await this.client.status(id,deadline)).body;
      if(s.billing.state==='refused'){await this.budget.refused(id);return {batch_id:id,status:s.status,error:s.error,recovery:this.retryable(s)?'Payment was refused. Add tokens in the Reach Dog console, then submit the catalog again with a new run_label to get a fresh quote.':null};}
      if(s.status==='completed'&&s.result_available&&s.billing.state==='settled'){
        await this.budget.settle(id,(s.billing.receipt as {deducted?:number})?.deducted??(s.billing.quote as {amount:number}).amount);
        return {batch_id:id,status:s.status,result:await this.client.results(id)};
      }
      if(['failed','cancelled','awaiting_acceptance','completed'].includes(s.status)||Date.now()+5000>=deadline)
        return {batch_id:id,status:s.status,billing:s.billing,error:s.error,result_available:s.result_available};
      await new Promise(r=>setTimeout(r,5000));
    }
  }
}
