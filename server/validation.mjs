const blank=v=>v===undefined||v===null||String(v).trim()==='';
const numeric=v=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(v).replaceAll(',','').trim());
function validDate(value){const m=String(value).match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/);if(!m)return false;const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));return d.getUTCFullYear()===+m[1]&&d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[3];}
export function validateWorkbook(def,body){
 if(!body||!Array.isArray(body.rows)||typeof body.applicable!=='boolean')throw Error('워크시트 입력 형식을 확인해 주세요.');
 if(!body.applicable)return;
 const fields={};
 const check=(row,prefix,list,required=true)=>{for(const field of list){const value=row[field.key],key=prefix+field.key;if(blank(value)){if(required&&field.required)fields[key]=field.label+' 항목을 입력해 주세요.';continue;}if(field.type==='decimal'&&String(value).trim()!=='모름'&&!numeric(value))fields[key]=field.label+' 항목은 숫자로 입력해 주세요.';if(field.type==='date'&&!validDate(value))fields[key]=field.label+' 날짜를 확인해 주세요.';}};
 body.rows.forEach((row,i)=>{check(row,i+'.',def.fields);for(const [j,car] of (row.vehicles||[]).entries())check(car,i+'.v'+j+':',def.fields.filter(f=>/^vehicle_\d+$/.test(f.key)),false);for(const [j,item]of(row.extra||[]).entries())if(!blank(item.amount)&&!numeric(item.amount))fields[i+'.extra'+j]='추가 항목 금액은 숫자로 입력해 주세요.';});
 if(Object.keys(fields).length){const error=Error('입력 내용을 확인해 주세요.');error.fields=fields;error.status=422;throw error;}
}
