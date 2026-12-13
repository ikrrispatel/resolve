import {createHash} from 'node:crypto';
import type {PaymentAdapter,PaymentInput,PaymentResult} from './types';
import {policyResult} from '../resolvers/policyVerifier';
import {evidenceFixture} from '../resolvers/evidenceFixtures';
/** Deterministic local double: no external funds move; every transaction is idempotent and auditable. */
export class LocalSettlementAdapter implements PaymentAdapter {
 private settled=new Map<string,PaymentResult>();
 async pay(input:PaymentInput):Promise<PaymentResult>{const prior=this.settled.get(input.attemptId);if(prior)return prior;const amount=Math.min(input.maxAmountUsd,.001);if(amount<=0)return {status:'FAILED',reason:'INVALID_AMOUNT'};input.onEvent?.('PAYMENT_REQUIRED',{amount,mode:'LOCAL_DOUBLE'});input.onEvent?.('PAYMENT_AUTHORIZED',{amount,mode:'LOCAL_DOUBLE'});const tx=createHash('sha256').update(`resolve-local:${input.attemptId}:${amount}`).digest('hex');const body=input.url.endsWith('/paid/policy')?policyResult((input.body as {contract:any}).contract):evidenceFixture(input.url.endsWith('/rich'));const result:PaymentResult={status:'SETTLED',amountUsd:amount,transaction:tx,responseStatus:200,responseBody:body,rawReceipt:{mode:'LOCAL_DOUBLE',transaction:tx}};this.settled.set(input.attemptId,result);return result;}
}
