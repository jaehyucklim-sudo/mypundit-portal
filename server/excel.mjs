import * as XLSX from '../public/vendor/xlsx.mjs';
export async function importSheet(action,file,template){
 if(!file)throw Error('엑셀 파일을 선택해 주세요.');
 const book=XLSX.read(await file.arrayBuffer(),{type:'array'}),values=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{header:1,defval:''});
 const stock=action==='stocks_import',standard=values.findIndex(r=>r.some(v=>String(v).includes(stock?'주식명 / 가상화폐명':'최초취득일/매수일'))),def=template.sections.find(d=>d.key===(stock?'stocks':'pfic'));
 const columns=standard>=0?(stock?['asset','quantity','acquired','sold','cost','proceeds',null,'tax_fee','currency','memo']:['asset','acquired','quantity','unit_cost',null,'disposal','sold','sold_quantity','unit_proceeds',null,'distribution',null,null,'year_end_price',null]):(values[0]||[]).map(h=>def.fields.find(f=>f.label===h||f.key===h)?.key);
 if(!columns.some(Boolean))throw Error('원본 템플릿의 열 제목을 유지해 주세요.');
 const convert=(key,v)=>{if(['acquired','sold'].includes(key)&&typeof v==='number'){const d=XLSX.SSF.parse_date_code(v);return d?`${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`:'';}return String(v??'');};
 return {rows:values.slice(standard>=0?standard+2:1).filter(r=>r[0]&&!String(r[0]).startsWith('예:')).map(r=>Object.fromEntries(columns.map((k,i)=>[k,convert(k,r[i])]).filter(([k])=>k)))};
}
export function workbookExcel(s){
 const book=XLSX.utils.book_new(),roleNames={PRIMARY:'본인',SPOUSE:'배우자',DEPENDENT:'부양가족'};
 for(const def of s.templates.sections){
  const entries=[],years=def.key==='pfic'&&['SFOP','SDOP'].includes(s.context.case.kind)?s.templates.pfic_years:s.context.case.collection_years;
  for(const p of s.context.people.filter(p=>def.roles.includes(p.role)))for(const year of years){const w=s.workbooks[[p.id,year,def.key].join(':')];for(const row of w?.body.rows?.length?w.body.rows:[{}])entries.push({p,year,w,row});}
  const vehicleFields=def.fields.filter(f=>/^vehicle_\d+$/.test(f.key)||f.key==='distance_unit'),vehicleCount=Math.max(0,...entries.map(e=>e.row.vehicles?.length||0)),extraCount=Math.max(0,...entries.map(e=>e.row.extra?.length||0));
  const columns=def.fields.map(f=>({label:f.label,value:r=>r[f.key]??''}));
  for(let i=0;i<vehicleCount;i++)for(const f of vehicleFields)columns.push({label:`차량 ${i+1} · ${f.key==='distance_unit'?'주행거리 단위':f.label}`,value:r=>r.vehicles?.[i]?.[f.key]??''});
  for(let i=0;i<extraCount;i++)for(const [key,label] of [['kind','구분'],['name','항목'],['amount','금액']])columns.push({label:`추가 항목 ${i+1} · ${label}`,value:r=>key==='kind'?({income:'기타수입',expense:'기타비용'}[r.extra?.[i]?.kind]||r.extra?.[i]?.kind||''):r.extra?.[i]?.[key]??''});
  const rows=[[s.context.case.name+' — '+def.title],['대상자','구분','연도','해당 여부',...columns.map(c=>c.label)],...entries.map(({p,year,w,row})=>[p.name,roleNames[p.role],year,w?.body.applicable===false?'해당 없음':w?'작성':'미작성',...columns.map(c=>c.value(row))])];
  const sheet=XLSX.utils.aoa_to_sheet(rows);sheet['!cols']=rows[1].map((x,i)=>({wch:i<4?16:Math.min(40,Math.max(18,String(x).length*2))}));sheet['!merges']=[{s:{r:0,c:0},e:{r:0,c:Math.min(rows[1].length-1,8)}}];sheet['!autofilter']={ref:XLSX.utils.encode_range({r:1,c:0},{r:rows.length-1,c:rows[1].length-1})};XLSX.utils.book_append_sheet(book,sheet,def.title.replace(/[\\/?*\[\]:]/g,' ').slice(0,31));
 }
 return XLSX.write(book,{type:'buffer',bookType:'xlsx'});
}
export function usersExcel(users){const book=XLSX.utils.book_new(),rows=[['고객명','로그인 아이디','이메일','전화번호','담당자'],...users.filter(u=>u.role==='CUSTOMER').map(u=>[u.name,u.login,u.email,u.phone,users.find(s=>String(s.id)===String(u.staff_id))?.name||''])];const sheet=XLSX.utils.aoa_to_sheet(rows);sheet['!cols']=[20,32,32,20,20].map(wch=>({wch}));XLSX.utils.book_append_sheet(book,sheet,'고객목록');return XLSX.write(book,{type:'buffer',bookType:'xlsx'});}
