// Rendering a bounded preview keeps large prefix reports responsive. Full exports
// retain the untouched evidence, traces, transforms and physical signatures.
export function reportPreview(value){
 const omitted=new Set(['traces','physicalEvidence','physicalFingerprint','fingerprint','settled','instances']);
 function compact(v,depth=0){
  if(depth>7)return '[See full JSON export]';
  if(typeof v==='string')return v.length>1200?v.slice(0,1200)+'… [See full JSON export]':v;
  if(Array.isArray(v)){const items=v.slice(0,12).map(x=>compact(x,depth+1));if(v.length>12)items.push({additionalEntries:v.length-12,completeEvidence:'Full JSON export'});return items;}
  if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,omitted.has(k)?'[Included in full JSON export]':compact(x,depth+1)]));
  return v;
 }
 return JSON.stringify(compact(value),null,2);
}
