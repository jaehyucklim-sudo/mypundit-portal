const KEY='mypundit.local.v2.workbooks';
let seed;
const clone=v=>structuredClone(v);
const read=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')}catch{return {}}};
const commit=state=>localStorage.setItem(KEY,JSON.stringify(state));
export async function workbookContext(id){seed??=await(await fetch('/workbook-seed.json')).json();const initial=seed.cases[id]||seed.cases['35'];const state=read();if(!state[id]){state[id]=clone(initial);commit(state);}else if(state[id].schema!==4){for(const [k,v] of Object.entries(initial.workbooks)){if(!state[id].workbooks[k]||state[id].workbooks[k].revision<=1)state[id].workbooks[k]=clone(v);}state[id].status=initial.status;state[id].templates=clone(initial.templates);state[id].schema=4;commit(state);}state[id].templates=clone(initial.templates);commit(state);return clone(state[id].context);}
export async function localApi(id,action,data=null,q={}){
 await workbookContext(id);const all=read(),s=all[id],ctx=s.context;const args=data||q;
 const key=[args.person_id,args.tax_year,args.section_key].join(':');
 const get=k=>clone(s.workbooks[k]||{revision:0,body:{applicable:true,rows:[]}});
 const done=result=>{commit(all);return clone(result);};
 switch(action){
  case 'templates':return clone(s.templates);
  case 'case':return clone(ctx);
  case 'worksheet_guide_save':ctx.guide_default=args.common;ctx.section_defaults=args.sections;ctx.section_required=args.required;ctx.section_guides[args.section]=args.guide;return done(args);
  case 'workbook_status':return clone(s.status);
  case 'workbook':return get(key);
  case 'workbook_save':{
   const previous=get(key);if(Number(args.revision)!==previous.revision)throw Error('다른 화면에서 수정되었습니다. 새로고침 후 다시 시도해 주세요.');
   const fields={};for(const [i,r] of args.body.rows.entries()){for(const f of s.templates.sections.find(d=>d.key===args.section_key)?.fields||[]){if(f.type==='decimal'&&r[f.key]&&String(r[f.key]).trim()!=='모름'&&!Number.isFinite(Number(String(r[f.key]).replaceAll(',',''))))fields[i+'.'+f.key]='숫자를 입력해 주세요.';}}
   if(Object.keys(fields).length){const e=Error('입력 내용을 확인해 주세요.');e.fields=fields;throw e;}
   s.workbooks[key]={revision:previous.revision+1,saved:true,body:clone(args.body)};
   s.status=s.status.filter(x=>[x.person_id,x.tax_year,x.section_key].join(':')!==key);s.status.push({person_id:args.person_id,tax_year:args.tax_year,section_key:args.section_key});return done(s.workbooks[key]);
  }
  case 'person_save':{const person={id:Math.max(1000,...ctx.people.map(p=>p.id))+1,name:args.name,role:args.role};ctx.people.push(person);return done(person);}
  case 'person_delete':ctx.people=ctx.people.filter(p=>p.id!==args.id);return done({});
  case 'workbook_import':{
   if(args.section_key==='personal')return {roles:[],source_year:Number(args.tax_year)-1};
   const current=get([args.person_id,args.tax_year,'financial'].join(':')),previous=get([args.person_id,Number(args.tax_year)-1,'financial'].join(':'));
   const rows=previous.body.rows.filter(r=>!current.body.rows.some(x=>x.account_number===r.account_number));current.body.rows.push(...rows);current.revision++;current.imported=rows.length;s.workbooks[[args.person_id,args.tax_year,'financial'].join(':')]=current;return done(current);
  }
  case 'workbook_submit':{
   const missing=[];for(const p of ctx.people)for(const def of s.templates.sections.filter(d=>d.roles.includes(p.role)))for(const y of ctx.case.collection_years){if(!s.status.some(x=>String(x.person_id)===String(p.id)&&Number(x.tax_year)===Number(y)&&x.section_key===def.key))missing.push(p.name+' · '+y+'년 · '+def.title);}
   if(missing.length)throw Error('저장하지 않은 항목이 있습니다.\n'+missing.join('\n'));
   ctx.reviews=ctx.reviews.filter(r=>r.target_type!=='WORKBOOK');ctx.reviews.push({id:1,revision:1,target_type:'WORKBOOK',status:'REVIEW_REQUESTED'});return done({});
  }
  case 'review_action':ctx.reviews=ctx.reviews.filter(r=>r.id!==args.id);return done({});
  case 'stocks_import':case 'pfic_import':{
   const file=args.get('file');if(!file)throw Error('엑셀 파일을 선택해 주세요.');
   const XLSX=await import('/vendor/xlsx.mjs');const book=XLSX.read(await file.arrayBuffer(),{type:'array'});const values=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{header:1,defval:''});
   const def=s.templates.sections.find(d=>d.key===(action==='stocks_import'?'stocks':'pfic'));const standard=values.findIndex(r=>r.some(v=>String(v).includes(action==='stocks_import'?'주식명 / 가상화폐명':'최초취득일/매수일')));
   const headers=values[standard>=0?standard:0]||[];const columns=standard>=0?(action==='stocks_import'?['asset','quantity','acquired','sold','cost','proceeds',null,'tax_fee','currency','memo']:['asset','acquired','quantity','unit_cost',null,'disposal','sold','sold_quantity','unit_proceeds',null,'distribution',null,null,'year_end_price',null]):headers.map(h=>def.fields.find(f=>f.label===h||f.key===h)?.key);
   if(!columns.some(Boolean))throw Error('원본 템플릿의 열 제목을 유지해 주세요.');
   const dateKeys=['acquired','sold'];const convert=(key,v)=>{if(dateKeys.includes(key)&&typeof v==='number'){const d=XLSX.SSF.parse_date_code(v);return d?`${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`:'';}if(key==='disposal')return String(v||'');return String(v??'');};
   return {rows:values.slice(standard>=0?standard+2:1).filter(r=>r[0]&&!String(r[0]).startsWith('예:')).map(r=>Object.fromEntries(columns.map((k,i)=>[k,convert(k,r[i])]).filter(([k])=>k)))};
  }
  default:throw Error('지원되지 않는 로컬 워크시트 작업: '+action);
 }
}
