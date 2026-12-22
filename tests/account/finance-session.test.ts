import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {financeChallenge,validFinanceProof,financeBearer,financeTokenHash} from '../../src/lib/account/finance-session';

test('Finance handoff uses a random verifier, not the published challenge',()=>{
 const verifier=randomBytes(32).toString('base64url');
 const challenge=financeChallenge(verifier);
 assert.equal(validFinanceProof(verifier),true);
 assert.equal(validFinanceProof(challenge),true);
 assert.notEqual(verifier,challenge);
 assert.notEqual(financeChallenge(challenge),challenge);
 for(const invalid of [null,'','../'+verifier,verifier+'=',{verifier},'A'.repeat(42)])assert.equal(validFinanceProof(invalid),false);
});
test('Finance sessions accept explicit bearer credentials and hash stored tokens',()=>{
 const token=randomBytes(32).toString('base64url');
 const request=(header:string)=>new Request('https://atlas.example/api/account/status',{headers:{Authorization:header}});
 assert.equal(financeBearer(request('Bearer '+token)),token);
 assert.equal(financeBearer(request('Bearer invalid')),null);
 assert.equal(financeBearer(request('Basic '+token)),null);
 assert.match(financeTokenHash(token),/^[a-f0-9]{64}$/);
 assert.notEqual(financeTokenHash(token),financeTokenHash(randomBytes(32).toString('base64url')));
});
