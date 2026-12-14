export function resolveScreen(url,manifest){const location=url,query=url.searchParams,view=query.get('view')||'dashboard';const isAdmin=location.pathname.includes('/admin')||location.pathname==='/admin';
function screen(){
 if(query.has('screen'))return query.get('screen');
 if(location.pathname.includes('/find-'))return location.pathname.includes('find-id')?'find-id':'find-pw';
 if(location.pathname.endsWith('/app/index.php'))return 'login';
 if(isAdmin){
  if(location.pathname.includes('customer-detail')||view==='customer'||(view==='dashboard'&&query.has('case_id')))return 'admin-customer-detail';
  if(location.pathname.includes('customer-cases')||view==='cases')return 'admin-cases';
  if(view==='catalog')return 'admin-catalog-'+(query.get('tab')||'services');
  if(view==='settings')return 'admin-settings-'+(query.get('tab')==='email'?'staff':query.get('tab')||'staff');
  if(view==='files')return 'admin-'+(query.get('panel')==='uploads'?'uploads':'documents');
  if(view==='sign'||view==='return')return 'admin-'+(query.get('panel')==='returns'||view==='return'?'returns':'sign');
  if(view==='work'||view==='workbook')return 'admin-workbook'+(query.get('section')&&query.get('section')!=='personal'?'-'+query.get('section'):'');
  return 'admin-'+view;
 }
 if(view==='workbook')return 'customer-workbook-'+(query.get('section')||'personal');
 if(view==='dashboard')return query.get('case_id')&&query.get('case_id')!=='0'?'customer-case':'customer-dashboard';
 if(view==='cases')return 'customer-dashboard';
 return 'customer-'+view;
}
let name=screen();
const exists=n=>manifest.some(p=>p.name===n);
const caseId=query.get('case_id'),userId=query.get('user_id');
if(isAdmin&&view==='dashboard'&&!query.has('case_id')&&exists('admin-dashboard-year-'+query.get('year')))name='admin-dashboard-year-'+query.get('year');
if(!query.has('screen')){
 if(isAdmin){
  if(userId&&exists('admin-account-'+userId))name='admin-account-'+userId;
  else if(view==='account'&&query.get('role')==='STAFF')name='admin-account-staff';
  else if(query.has('customer_id')&&exists('admin-cases-'+query.get('customer_id')))name='admin-cases-'+query.get('customer_id');
  else if(caseId){let specific='admin-'+view+'-'+caseId+(query.get('panel')?'-'+query.get('panel'):'');if(view==='dashboard'||location.pathname.includes('customer-detail'))specific='admin-case-'+caseId;if(exists(specific))name=specific;}
 }else if(caseId==='27'){
  let specific='customer-27-'+(view==='workbook'?'workbook-'+(query.get('section')||'personal'):view);if(exists(specific))name=specific;
 }
}

if(name.endsWith('workbook-dependent'))name=name.replace('workbook-dependent','workbook-personal');
if(!isAdmin&&(query.get('preview_case')||query.has('preview')&&caseId)&&exists('customer-preview-'+(query.get('preview_case')||caseId)+'-'+view))name='customer-preview-'+(query.get('preview_case')||caseId)+'-'+view;
const previewId=query.get('preview_case')||(query.has('preview')?caseId:null);
if(!isAdmin&&previewId&&view==='workbook'){
 const prefix='customer-preview-'+previewId+'-workbook-';
 const exact=prefix+(query.get('section')||'personal')+'-'+(query.get('person_id')||'0')+'-'+(query.get('tax_year')||'0');
 if(exists(exact))name=exact;
 else {const candidates=manifest.filter(x=>x.name.startsWith(prefix+(query.get('section')||'personal')+'-'));const person=query.get('person_id');const year=query.get('tax_year');const match=candidates.find(x=>(!person||x.name.split('-').at(-2)===person)&&(!year||x.name.split('-').at(-1)===year));if(match)name=match.name;}
}
if(isAdmin&&['work','workbook'].includes(view)&&!['35','27'].includes(caseId)){const prefix='admin-work-'+caseId+'-'+(query.get('section')||'personal')+'-';const available=manifest.filter(x=>x.name.startsWith(prefix));name=available.find(x=>x.name===prefix+query.get('person_id'))?.name||available[0]?.name||name;}
return name;
}
