export const MAX_EMAIL_STEPS=20;
export const allStepNumbers=Array.from({length:MAX_EMAIL_STEPS},(_,i)=>i+1);
export const stepRichKeys=allStepNumbers.map(n=>`step_${n}_body`);
export function emailStepCount(value){
 const count=value?.step_count===undefined?3:Number(value.step_count);
 return Number.isInteger(count)?Math.min(MAX_EMAIL_STEPS,Math.max(0,count)):3;
}
export const emailStepNumbers=value=>allStepNumbers.slice(0,emailStepCount(value));
export const visibleEmailSteps=value=>emailStepNumbers(value).filter(n=>value[`step_${n}_title`]?.trim()||value[`step_${n}_body`]?.trim());
export function reorderEmailSteps(value,order){
 const result={...value,step_count:String(order.length),rich:{...value.rich}};
 for(const key of Object.keys(result))if(/^step_\d+_(title|body)$/.test(key))delete result[key];
 for(const key of Object.keys(result.rich))if(/^step_\d+_body$/.test(key))delete result.rich[key];
 order.forEach((old,index)=>{
  for(const suffix of ['title','body'])result[`step_${index+1}_${suffix}`]=String(value[`step_${old}_${suffix}`]||'');
  const rich=value.rich?.[`step_${old}_body`];if(rich!==undefined)result.rich[`step_${index+1}_body`]=rich;
 });
 if(!Object.keys(result.rich).length)delete result.rich;
 return result;
}
