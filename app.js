'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:prefs.showDecimals===true?2:0,maximumFractionDigits:prefs.showDecimals===true?2:0}).format(Number(n||0)/100);
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const fmtDate=d=>new Date(d+'T12:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
const validDrive=s=>{try{let u=new URL(s);return u.protocol==='https:'&&['drive.google.com','docs.google.com'].includes(u.hostname)&&!u.username&&!u.password}catch{return false}};
const paise=v=>{const n=Math.round(Number(v||0)*100);if(!Number.isSafeInteger(n)||n<0)throw Error('Enter a valid amount');return n};
const uid=()=>crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2);
let db, records=[], prefs={}, editing=null, tab='overview', saveInProgress=false, transferTarget=null, transferBusy=false, fundingTarget=null, fundingBusy=false;
const modes=['UPI','Bank transfer / NEFT / RTGS / IMPS','Cash','Cheque','Card','Other'];
const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
function transaction(stores,mode,run){return new Promise((resolve,reject)=>{const tx=db.transaction(stores,mode);let result;tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Transaction aborted'));try{result=run(tx)}catch(e){tx.abort();reject(e)}})}
async function init(){const r=indexedDB.open('hisab-vault',1);r.onupgradeneeded=()=>{r.result.createObjectStore('payments',{keyPath:'id'});r.result.createObjectStore('prefs')};db=await request(r);await reload();render();if(navigator.storage?.persisted)navigator.storage.persisted().then(p=>{if(!p&&navigator.storage.persist)navigator.storage.persist().catch(()=>{})}).catch(()=>{});}
async function reload(){const tx=db.transaction(['payments','prefs'],'readonly');const [data,p]=await Promise.all([request(tx.objectStore('payments').getAll()),request(tx.objectStore('prefs').get('settings'))]);records=data;prefs=p||{};}
async function savePrefs(p){await transaction(['prefs'],'readwrite',tx=>tx.objectStore('prefs').put(p,'settings'));prefs=p}
function toast(s){const box=$('#toast');box.textContent=s;box.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>box.style.display='none',3000)}
const folderLink=()=>prefs.folder&&validDrive(prefs.folder)?'<a class="smallbtn" href="'+esc(prefs.folder)+'" target="_blank" rel="noopener noreferrer">Open Drive folder ↗</a>':'';
const icons={overview:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',payments:'<path d="M4 6h16v14H4zM4 10h16M15 15h5"/>',funding:'<path d="M3 20h18M5 17v-6m7 6V7m7 10V3"/><path d="m15 7 4-4 4 4"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',edit:'<path d="m15 5 4 4M4 20l4-.8L20 7l-4-4L4 15z"/>',plus:'<path d="M12 5v14M5 12h14"/>',chevron:'<path d="m9 5 7 7-7 7"/>',folder:'<path d="M3 7h7l2 2h9v11H3zM3 7V4h7l2 2h7"/>',target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',wallet:'<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 9h18m-5 5h5"/><circle cx="16" cy="14" r=".6"/>',bank:'<path d="m3 9 9-6 9 6zM3 21h18M6 10v8m6-8v8m6-8v8"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',move:'<path d="M5 12h14m-6-6 6 6-6 6"/>'};
// Legacy, clearly named loan sources roll into the dedicated loan amount once, not twice.
const isLegacyLoan=s=>/^(?:(?:expected|planned|sanctioned|approved)\s+)?(?:bank|home|plot|housing)\s+loan$/i.test(String(s.label||'').trim());
function fundingState(p,rs){
 const all=Array.isArray(p.sources)?p.sources:[],sources=all.filter(x=>!isLegacyLoan(x));
 const loan=Number.isSafeInteger(p.bankLoan)?p.bankLoan:all.filter(isLegacyLoan).reduce((sum,x)=>sum+x.amount,0);
 const disbursed=rs.reduce((sum,r)=>sum+(r.fromBankLoan===true?r.amount:0),0);
 const received=Number.isSafeInteger(p.loanReceived)&&p.loanReceived>=0?p.loanReceived:0;
 return {sources,loan,disbursed,received,loanOutstanding:Math.max(0,loan-disbursed-received)};
}
const svg=(name,extra='')=>'<svg class="'+extra+'" viewBox="0 0 24 24" aria-hidden="true">'+(icons[name]||icons.overview)+'</svg>';
function amount(n,extra=''){const t=money(n);return '<span class="amount '+extra+(t.length>15?' amount-long':t.length>12?' amount-medium':'')+'">'+esc(t)+'</span>'}
function getSummary(){
 const total=records.reduce((s,r)=>s+r.amount,0),applied=records.reduce((s,r)=>s+(r.excludeFromEstimate===true?0:r.amount),0),excluded=total-applied;
 const {sources,loan,disbursed,received,loanOutstanding}=fundingState(prefs,records);
 const estimated=prefs.estimated||0,remaining=Math.max(0,estimated-applied),available=prefs.available||0,otherPlanned=sources.reduce((a,x)=>a+x.amount,0),ownNeeded=Math.max(0,remaining-loanOutstanding),gap=Math.max(0,ownNeeded-available-otherPlanned);
 return {total,applied,excluded,sources,loan,disbursed,received,loanOutstanding,estimated,remaining,available,otherPlanned,ownNeeded,gap};
}
function render(){
 const navItems=[['overview','Overview'],['payments','Payments'],['funding','Funding'],['settings','Settings']];
 $('#nav').innerHTML=navItems.map(([k,label])=>'<button class="'+(tab===k?'active':'')+'" data-tab="'+k+'" '+(tab===k?'aria-current="page"':'')+'>'+svg(k)+esc(label)+'</button>').join('');
 const s=getSummary();
 if(tab==='settings'){renderSettings();return}
 if(tab==='payments'){renderPayments(s);return}
 if(tab==='funding'){renderFunding(s);return}
 renderOverview(s);
}
const pageHeading=(title,action='')=>'<div class="page-heading"><h1>'+esc(title)+'</h1>'+action+'</div>';
function loanStatusLabel(s){
 if(s.disbursed+s.received>s.loan)return 'Review figures';
 if(s.loan>0&&s.loanOutstanding===0)return 'Fully disbursed';
 if(s.disbursed+s.received>0)return 'Partially disbursed';
 if(prefs.loanStatus==='sanctioned')return 'Sanctioned';
 return s.loan>0?'Expected':'Not set';
}
function fundingLine(label,value,options={}){
 return '<div class="reconcile-line '+(options.total?'reconcile-total':'')+'"><span>'+esc(label)+'</span><strong>'+(options.minus&&value>0?'<span class="minus">−</span>':'')+amount(value)+'</strong></div>';
}
function loanFigures(s,showActions=false){
 const direct=records.filter(r=>r.fromBankLoan===true);
 return '<div class="loan-figures">'+fundingLine(prefs.loanStatus==='sanctioned'?'Sanctioned loan total':'Expected loan total',s.loan)+fundingLine('Paid directly by bank',s.disbursed,{minus:true})+fundingLine('Received into available funds',s.received,{minus:true})+fundingLine('Loan still to be disbursed',s.loanOutstanding,{total:true})+
 (s.disbursed+s.received>s.loan?'<p class="loan-warning">Recorded disbursements exceed the loan total by '+money(s.disbursed+s.received-s.loan)+'. Review the amount or loan-funded payments below.</p>':'')+
 (showActions&&direct.length?'<details class="loan-details"><summary>Review direct bank payments ('+direct.length+')</summary>'+direct.map(r=>'<div class="row loan-payment"><div><strong>'+esc(r.recipient||'Payment')+'</strong><br><small>'+esc(fmtDate(r.date))+'</small></div>'+amount(r.amount)+'<button class="icon-button" data-edit="'+esc(r.id)+'" aria-label="Edit loan payment">'+svg('edit')+'</button></div>').join('')+'</details>':'')+'</div>';
}
function reconciliation(s,overview=false){
 const {estimated,remaining,available,loanOutstanding,otherPlanned,gap}=s;
 return '<section class="card reconcile-card"><div class="section reconcile-heading"><h2>Funds to arrange</h2>'+(overview?'<button class="text-action" data-tab="funding">Details '+svg('chevron')+'</button>':'')+'</div>'+
 (estimated?fundingLine('Unpaid property balance',remaining):'<p class="sub">Set the property estimate to calculate your shortfall.</p>')+
 '<div class="loan-summary"><div class="row"><div><small>'+(prefs.loanStatus==='sanctioned'?'Sanctioned loan total':'Expected loan total')+'</small><div class="loan-total">'+amount(s.loan)+'</div><span class="status-mini">'+esc(loanStatusLabel(s))+'</span></div><button class="icon-button" id="loanDashboard" aria-label="Edit bank loan">'+svg('edit')+'</button></div><details class="loan-details"><summary>How pending loan is calculated</summary>'+loanFigures(s,overview)+'</details></div>'+
 fundingLine('Less: Loan pending disbursement',loanOutstanding,{minus:true})+fundingLine('Less: Available now',available,{minus:true})+fundingLine('Less: Other planned funds',otherPlanned,{minus:true})+
 '<div class="reconcile-result"><div><span>Extra funds to arrange</span><small>After the funding plan</small></div><div class="result-value">'+(estimated?amount(gap):'—')+'</div></div>'+
 '<p class="reconcile-note">'+(gap===0&&estimated?'Covered by current funding plan. ':'')+'Only the undisbursed loan is deducted here. Already-paid or received loan funds are not counted again.</p></section>';
}
function renderOverview(s){
 const {estimated,applied,excluded,remaining}=s;
 const percentage=estimated?Math.round(applied/estimated*100):0;
 $('#main').innerHTML=pageHeading(prefs.project||'Overview',prefs.folder&&validDrive(prefs.folder)?'<a class="icon-button" aria-label="Open Drive folder" title="Open Drive folder" href="'+esc(prefs.folder)+'" target="_blank" rel="noopener noreferrer">'+svg('folder')+'</a>':'')+
 '<section class="hero overview-hero"><div class="hero-head"><span>Property cost</span><button id="editEstimate" class="icon-button" aria-label="Edit estimated cost">'+svg('edit')+'</button></div><div class="hero-value">'+(estimated?amount(estimated):'<span class="not-set">Set estimate</span>')+'</div>'+
 '<div class="progress"><span style="width:'+Math.min(100,percentage)+'%"></span></div><div class="progress-label"><span>Paid towards estimate</span><strong>'+(estimated?percentage+'%':'—')+'</strong></div>'+
 '<div class="property-breakdown">'+fundingLine('Paid towards property',applied,{minus:true})+(estimated?fundingLine('Unpaid property balance',remaining,{total:true}):'')+'</div>'+
 (excluded?'<button class="outside-fee" data-tab="payments">+'+amount(excluded)+' paid outside estimate '+svg('chevron')+'</button>':'')+'</section>'+
 reconciliation(s,true)+
 '<div class="overview-actions"><button class="primary" id="add">'+svg('plus')+'<span>Record payment</span></button><button class="secondary" data-tab="funding">'+svg('funding')+'<span>Funding plan</span></button></div>';
 $('#editEstimate').onclick=()=>editEstimate(estimated);$('#add').onclick=()=>openEditor();$('#loanDashboard').onclick=()=>openFundingEditor('loan');
}
function overviewMetric(icon,label,value,dest,tone){return '<button class="compact-row" data-tab="'+dest+'"><span class="tile-icon '+tone+'">'+svg(icon)+'</span><span class="compact-label">'+esc(label)+'</span>'+amount(value)+svg('chevron','row-chevron')+'</button>'}
async function editEstimate(estimated){const v=prompt('Estimated total amount required (₹)',estimated?String(estimated/100):'');if(v===null)return;try{await savePrefs({...prefs,estimated:paise(v)});render();toast('Estimate updated.')}catch{toast('Enter a valid estimate.')}}
function renderPayments(s){
 const filtered=records.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.updated.localeCompare(a.updated));
 $('#main').innerHTML=pageHeading('Payments','<button class="icon-button" id="addTop" aria-label="Record payment">'+svg('plus')+'</button>')+
 '<section class="card payment-total"><small>Total paid</small><div class="screen-total" id="total">'+amount(s.total)+'</div><div class="payment-breakdown"><div><small>Applied to estimate</small>'+amount(s.applied)+'</div><div><small>Outside estimate</small>'+amount(s.excluded)+'</div></div></section>'+
 '<button class="primary wide" id="add">'+svg('plus')+' Record payment</button><div class="section"><h2>Payment history</h2><span class="sub">'+records.length+' records</span></div><label class="search-wrap">'+svg('search')+'<input id="search" type="search" aria-label="Search payments" placeholder="Search payments"></label><div id="history">'+listHTML(filtered)+'</div>';
 $('#add').onclick=$('#addTop').onclick=()=>openEditor();$('#search').oninput=e=>{const q=e.target.value.toLowerCase();$('#history').innerHTML=listHTML(filtered.filter(r=>[r.date,fmtDate(r.date),r.mode,r.recipient,r.notes,r.link,money(r.amount)].join(' ').toLowerCase().includes(q)))};
}
function renderFunding(s){
 const {sources,loan,disbursed,received,loanOutstanding,estimated,remaining,available,otherPlanned,ownNeeded,gap}=s;
 $('#main').innerHTML=pageHeading('Funding','<button class="icon-button" id="addFundingTop" aria-label="Add funding source">'+svg('plus')+'</button>')+
 reconciliation(s,false)+
 '<section class="card funding-available"><div class="card-heading"><span class="tile-icon available-tone">'+svg('wallet')+'</span><div><h3>Available now</h3><small>Unspent funds</small></div><button class="icon-button" id="editAvailable" aria-label="Edit available funds">'+svg('edit')+'</button></div><div class="funding-value" id="availableNow">'+amount(available)+'</div>'+transferHistory(prefs.transfers)+'</section>'+
 '<section class="card funding-loan"><div class="card-heading"><span class="tile-icon loan-tone">'+svg('bank')+'</span><div><h3>Bank loan</h3><span class="status-mini">'+esc(loanStatusLabel(s))+'</span></div><button class="icon-button" id="editLoanBottom" aria-label="Edit loan">'+svg('edit')+'</button></div><small>'+(prefs.loanStatus==='sanctioned'?'Sanctioned total':'Expected total')+'</small><div class="funding-value">'+amount(loan)+'</div>'+(prefs.loanStatus==='sanctioned'&&prefs.loanSanctionDate?'<small>Sanctioned on '+esc(fmtDate(prefs.loanSanctionDate))+'</small>':'')+loanFigures(s,true)+(loanOutstanding>0?'<button class="move-btn secondary wide" data-move-loan>'+svg('move')+' Move to available</button>':'')+'</section>'+
 '<div class="section"><h2>Other planned</h2>'+amount(otherPlanned)+'</div><div class="funding-list">'+fundingList(sources)+ '</div><button type="button" class="primary wide" id="newFunding">'+svg('plus')+' Add funding source</button>';
 $('#newFunding').onclick=$('#addFundingTop').onclick=()=>openFundingEditor('new');
 $('#editLoanBottom').onclick=$('#loanDashboard').onclick=()=>openFundingEditor('loan');
 $('#editAvailable').onclick=()=>openFundingEditor('available');
}
function fundingList(sources){return sources.length?sources.map((s,i)=>'<article class="card funding-source"><div class="card-heading"><span class="tile-icon plan-tone">'+svg('clock')+'</span><div><h3>'+esc(s.label)+'</h3><small>Planned funding</small></div><button class="icon-button" data-edit-source="'+i+'" aria-label="Edit '+esc(s.label)+'">'+svg('edit')+'</button></div><div class="funding-value">'+amount(s.amount)+'</div>'+(s.amount>0?'<button class="secondary wide move-btn" data-move-source="'+i+'">'+svg('move')+' Move to available</button>':'')+'</article>').join(''):'<div class="card empty">No planned funding sources yet.</div>'}
function changeFunding(p,rs,target,value,label,loanStatus=p.loanStatus||'expected',loanSanctionDate=p.loanSanctionDate||''){
 const state=fundingState(p,rs);
 if(!Number.isSafeInteger(value)||value<0)throw Error('Enter a valid amount.');
 if(target==='available')return {...p,available:value};
 if(target==='loan'){if(!['expected','sanctioned'].includes(loanStatus))throw Error('Select a valid loan status.');if(loanStatus==='sanctioned'&&value<=0)throw Error('Enter the sanctioned loan amount.');return {...p,bankLoan:value,sources:state.sources,loanStatus,loanSanctionDate:loanStatus==='sanctioned'&&/^\d{4}-\d{2}-\d{2}$/.test(loanSanctionDate)?loanSanctionDate:''}}
 label=String(label||'').trim();
 if(!label||value<=0)throw Error('Enter a source name and positive amount.');
 if(isLegacyLoan({label}))throw Error('Use the dedicated bank loan field.');
 const sources=state.sources.slice(), item={label,amount:value};
 if(target==='new')sources.push(item);else{if(!Number.isInteger(target)||!sources[target])throw Error('Source not found.');sources[target]={...sources[target],...item}}
 return {...p,bankLoan:state.loan,sources};
}
function openFundingEditor(target){
 const state=fundingState(prefs,records), source=typeof target==='number'?state.sources[target]:null;
 if(typeof target==='number'&&!source)return;
 fundingTarget=target;
 const isNew=target==='new',isLoan=target==='loan',isAvailable=target==='available',isSource=isNew||!!source;
 $('#fundingTitle').textContent=isNew?'Add funding source':isLoan?'Edit bank loan':isAvailable?'Edit available funds':'Edit funding source';
 $('#fundingNameWrap').hidden=!isSource;$('#fundingName').required=isSource;$('#fundingName').value=source?.label||'';
 const input=$('#fundingAmount');input.min=isSource?'0.01':'0';input.value=isNew?'':String((source?.amount??(isLoan?state.loan:prefs.available||0))/100);
 $('#loanStatusFields').hidden=!isLoan;$('#loanStatus').value=prefs.loanStatus==='sanctioned'?'sanctioned':'expected';$('#loanSanctionDate').value=prefs.loanSanctionDate||'';syncLoanStatus();
 $('#fundingAmountLabel').textContent=isLoan?($('#loanStatus').value==='sanctioned'?'Sanctioned total loan (₹)':'Expected total bank loan (₹)'):isAvailable?'Available funds (₹)':'Expected amount (₹)';
 $('#fundingHint').textContent=isLoan?'Enter the full sanctioned / expected amount, not the balance. Recorded disbursements: '+money(state.disbursed+state.received)+'. Pending: '+money(state.loanOutstanding)+'.':isAvailable?'Enter unspent funds currently available.':'';
 $('#fundingHint').hidden=!(isLoan||isAvailable);$('#fundingDelete').hidden=!source;
 $('#fundingEditor').showModal();
}
function syncLoanStatus(){const sanctioned=$('#loanStatus').value==='sanctioned';$('#loanSanctionDateWrap').hidden=!sanctioned;if(fundingTarget==='loan')$('#fundingAmountLabel').textContent=sanctioned?'Sanctioned total loan (₹)':'Expected total bank loan (₹)'}
$('#loanStatus').onchange=syncLoanStatus;
$('#fundingClose').onclick=()=>$('#fundingEditor').close();
$('#fundingForm').onsubmit=async e=>{e.preventDefault();if(fundingBusy)return;fundingBusy=true;const btn=$('#fundingSave');btn.disabled=true;
 try{const next=changeFunding(prefs,records,fundingTarget,paise($('#fundingAmount').value),$('#fundingName').value,$('#loanStatus').value,$('#loanSanctionDate').value);await savePrefs(next);$('#fundingEditor').close();render();toast(fundingTarget==='new'?'Funding source added.':'Funding updated.')}catch(err){toast(err.message||'Could not save funding.')}finally{fundingBusy=false;btn.disabled=false}};
$('#fundingDelete').onclick=async()=>{if(fundingBusy||typeof fundingTarget!=='number'||!confirm('Delete this planned funding source? Received amounts will not be changed.'))return;fundingBusy=true;
 try{const state=fundingState(prefs,records);await savePrefs({...prefs,bankLoan:state.loan,sources:state.sources.filter((_,i)=>i!==fundingTarget)});$('#fundingEditor').close();render();toast('Funding source deleted.')}catch{toast('Unable to delete funding source.')}finally{fundingBusy=false}};
function transferHistory(items){if(!Array.isArray(items)||!items.length)return '';return '<details class="transfer-history"><summary>Received funding history ('+items.length+')</summary>'+items.slice().reverse().map(t=>'<div class="row transfer-item"><div><strong>'+esc(t.label)+'</strong><br><small>'+esc(fmtDate(t.date))+'</small></div><strong class="success">+'+amount(t.amount)+'</strong></div>').join('')+'<small>Past receipts; amounts may since have been spent.</small></details>'}
function moveFunding(p,rs,target,amount,date){
 const state=fundingState(p,rs), isLoan=target==='loan', source=isLoan?null:state.sources[target], max=isLoan?state.loanOutstanding:source?.amount;
 if(!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(max)||amount>max)throw Error('Amount exceeds remaining funding');
 const available=(p.available||0)+amount;if(!Number.isSafeInteger(available))throw Error('Amount too large');
 const sources=state.sources.map((x,i)=>!isLoan&&i===target?{...x,amount:x.amount-amount}:x).filter(x=>x.amount>0);
 return {...p,available,sources,bankLoan:state.loan,loanReceived:state.received+(isLoan?amount:0),transfers:[...(Array.isArray(p.transfers)?p.transfers:[]),{label:isLoan?'Bank loan':source.label,amount,date}]};
}
function openTransfer(target){
 const state=fundingState(prefs,records),source=target==='loan'?{label:'Bank loan',amount:state.loanOutstanding}:state.sources[target];if(!source||source.amount<=0)return;
 transferTarget=target;$('#transferName').textContent=source.label;$('#transferRemaining').textContent=money(source.amount);const input=$('#transferAmount');input.value=(source.amount/100).toFixed(2);input.max=String(source.amount/100);
 $('#transferDate').value=today();$('#transferEditor').showModal();
}
$('#transferClose').onclick=()=>$('#transferEditor').close();
$('#transferForm').onsubmit=async e=>{e.preventDefault();if(transferBusy)return;transferBusy=true;const btn=$('#transferSubmit');btn.disabled=true;try{const amount=paise($('#transferAmount').value),date=$('#transferDate').value;if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Invalid date');const next=moveFunding(prefs,records,transferTarget,amount,date);await savePrefs(next);$('#transferEditor').close();render();toast(money(amount)+' moved to available funds.')}catch{toast('Could not move funds. Check the amount and available planned balance.')}finally{transferBusy=false;btn.disabled=false}};
function listHTML(data){if(!data.length)return '<div class="card empty">No payments to display.<br>Record a payment to start tracking your total.</div>';return data.map(r=>'<article class="card"><div class="row"><div><h3>'+esc(r.recipient||'Payment')+'</h3><small>'+esc(fmtDate(r.date))+' · '+esc(r.mode)+'</small>'+(r.excludeFromEstimate===true?'<div><span class="chip warn">Outside estimate</span></div>':'')+(r.fromBankLoan===true?'<div><span class="chip loan-chip">Direct bank loan payment</span></div>':'')+'</div><div class="metric">'+amount(r.amount)+'</div></div>'+(r.notes?'<p class="sub">'+esc(r.notes)+'</p>':'')+(r.link?'<div class="file"><a href="'+esc(r.link)+'" target="_blank" rel="noopener noreferrer">📎 Open linked Drive file ↗</a></div>':'')+'<div class="actions"><button class="smallbtn" data-edit="'+esc(r.id)+'">Edit</button><button class="smallbtn danger" data-delete="'+esc(r.id)+'">Delete</button></div></article>').join('')}
function openEditor(r){ editing=r?.id||null;$('#dialogTitle').textContent=r?'Edit payment':'Record payment';$('#fields').innerHTML='<label>Payment date *<input name="date" type="date" required value="'+esc(r?.date||today())+'"></label><label>Payment amount (₹) *<input name="amount" type="number" inputmode="decimal" step="0.01" min="0.01" max="999999999999" required placeholder="0.00" value="'+(r?r.amount/100:'')+'"></label><label>Payment mode *<select name="mode" required><option value="">Select payment mode</option>'+modes.map(m=>'<option '+(r?.mode===m?'selected':'')+'>'+esc(m)+'</option>').join('')+'</select></label><div class="exclude-option"><label class="check"><input name="excludeFromEstimate" type="checkbox" '+(r?.excludeFromEstimate===true?'checked':'')+'> Exclude from estimated cost</label><small>Record this expense in total payments, but do not deduct it from the estimated cost (e.g. separate bank processing fee).</small></div><div class="loan-option"><label class="check"><input name="fromBankLoan" type="checkbox" '+(r?.fromBankLoan===true?'checked':'')+'> Paid directly by bank (loan disbursement)</label><small>Tick only when the bank pays the recipient directly. If the loan money was already moved to available funds, leave this unticked to avoid double-counting.</small></div><label>Paid to (optional)<input name="recipient" maxlength="160" placeholder="Recipient name" value="'+esc(r?.recipient||'')+'"></label><label>Google Drive file link<input name="link" type="url" placeholder="https://drive.google.com/..." value="'+esc(r?.link||'')+'"><small>In Drive, copy the file link and paste it here. The file stays in your Drive.</small></label><label>Notes / payment reference (optional)<textarea name="notes" maxlength="3000" placeholder="Purpose or transaction reference">'+esc(r?.notes||'')+'</textarea></label>';
 $('#editor').showModal()}
$('#close').onclick=()=>$('#editor').close();
$('#form').onsubmit=async e=>{e.preventDefault();if(saveInProgress)return;const f=new FormData(e.currentTarget),link=String(f.get('link')).trim(),amount=Math.round(Number(f.get('amount'))*100);
 if(link&&!validDrive(link)){toast('Paste a valid Google Drive or Google Docs HTTPS link.');return}if(!Number.isSafeInteger(amount)||amount<=0){toast('Enter a valid positive amount.');return}
 const r={id:editing||uid(),date:String(f.get('date')),amount,mode:String(f.get('mode')),excludeFromEstimate:f.has('excludeFromEstimate'),fromBankLoan:f.has('fromBankLoan'),recipient:String(f.get('recipient')).trim(),link,notes:String(f.get('notes')).trim(),updated:new Date().toISOString()};saveInProgress=true;try{await transaction(['payments'],'readwrite',tx=>tx.objectStore('payments').put(r));await reload();$('#editor').close();render();toast('Payment saved. Total updated.')}catch{toast('Could not save payment. Your information is still in the form.')}finally{saveInProgress=false}};
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;if(b.hasAttribute('data-edit-source')){openFundingEditor(Number(b.dataset.editSource));return}if(b.hasAttribute('data-move-loan')){openTransfer('loan');return}if(b.hasAttribute('data-move-source')){openTransfer(Number(b.dataset.moveSource));return}if(b.dataset.tab){tab=b.dataset.tab;render();window.scrollTo({top:0,behavior:'instant'});return}if(b.dataset.edit){const r=records.find(x=>x.id===b.dataset.edit);if(r)openEditor(r)}if(b.dataset.delete&&confirm('Delete this payment? The total will be recalculated.')){try{await transaction(['payments'],'readwrite',tx=>tx.objectStore('payments').delete(b.dataset.delete));await reload();render();toast('Payment deleted.')}catch{toast('Delete failed.')}}});
$('#settings').onclick=()=>{tab='settings';render();window.scrollTo(0,0)};
function download(blob,name){const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)}
const bytesTo64=b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)};
const from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function keyFor(password,salt){const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function exportBackup(){const pass=prompt('Create a backup password (at least 8 characters). Keep it safe.');if(!pass)return;if(pass.length<8){toast('Use at least 8 characters.');return}if(prompt('Confirm the backup password')!==pass){toast('Passwords do not match.');return}try{const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await keyFor(pass,salt);const data=new TextEncoder().encode(JSON.stringify({version:1,records,prefs}));const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,data));download(new Blob([JSON.stringify({format:'hisab-vault-encrypted',version:1,salt:bytesTo64(salt),iv:bytesTo64(iv),cipher:bytesTo64(cipher)})],{type:'application/json'}),'hisab-vault-'+today()+'.json');toast('Encrypted backup exported. Save it to Drive.')}catch{toast('Backup export failed. Use HTTPS or localhost.')}} 
async function restoreBackup(file){if(!file)return;const pass=prompt('Enter the backup encryption password');if(!pass)return;try{if(file.size>30e6)throw Error();const obj=JSON.parse(await file.text());if(obj.format!=='hisab-vault-encrypted'||obj.version!==1)throw Error();const key=await keyFor(pass,from64(obj.salt)),clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:from64(obj.iv)},key,from64(obj.cipher));const data=JSON.parse(new TextDecoder().decode(clear));if(data.version!==1||!Array.isArray(data.records)||!data.prefs||!data.records.every(r=>typeof r.id==='string'&&Number.isSafeInteger(r.amount)&&r.amount>0&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&modes.includes(r.mode)&&typeof r.updated==='string'&&typeof r.recipient==='string'&&typeof r.notes==='string'&&typeof r.link==='string'&&(!r.link||validDrive(r.link))&&(r.excludeFromEstimate===undefined||typeof r.excludeFromEstimate==='boolean')&&(r.fromBankLoan===undefined||typeof r.fromBankLoan==='boolean')))throw Error();if(!confirm('Replace current payments with '+data.records.length+' records from this backup? Export your existing data first if needed.'))return;const validAmount=n=>Number.isSafeInteger(n)&&n>=0?n:0;const newPrefs={showDecimals:data.prefs.showDecimals===true,loanStatus:data.prefs.loanStatus==='sanctioned'?'sanctioned':'expected',loanSanctionDate:typeof data.prefs.loanSanctionDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(data.prefs.loanSanctionDate)?data.prefs.loanSanctionDate:'',project:String(data.prefs.project||'').slice(0,160),folder:validDrive(data.prefs.folder)?data.prefs.folder:'',estimated:validAmount(data.prefs.estimated),...(Number.isSafeInteger(data.prefs.bankLoan)&&data.prefs.bankLoan>=0?{bankLoan:data.prefs.bankLoan}:{}),available:validAmount(data.prefs.available),loanReceived:validAmount(data.prefs.loanReceived),transfers:Array.isArray(data.prefs.transfers)?data.prefs.transfers.filter(t=>t&&typeof t.label==='string'&&Number.isSafeInteger(t.amount)&&t.amount>0&&typeof t.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(t.date)).map(t=>({label:t.label.slice(0,100),amount:t.amount,date:t.date})):[],sources:Array.isArray(data.prefs.sources)?data.prefs.sources.filter(x=>x&&typeof x.label==='string').map(x=>({label:x.label.slice(0,100),amount:validAmount(x.amount)})):[]};await transaction(['payments','prefs'],'readwrite',tx=>{const store=tx.objectStore('payments');store.clear();data.records.forEach(r=>store.put(r));tx.objectStore('prefs').put(newPrefs,'settings')});await reload();render();toast('Backup restored.')}catch{toast('Restore failed: invalid backup or incorrect password. No data replaced.')}} 
function renderSettings(){$('#main').innerHTML=pageHeading('Settings')+'<section class="card"><h2>Display</h2><label class="switch-row"><span><strong>Show decimal places</strong><small>Display paise on amounts. Calculations always use exact amounts.</small></span><input id="decimalToggle" type="checkbox" role="switch" '+(prefs.showDecimals===true?'checked':'')+'></label></section><section class="card"><h2>Project & Drive</h2><form id="prefForm"><label>Project name<input name="project" maxlength="160" placeholder="Sanctuary Plot" value="'+esc(prefs.project||'')+'"></label><label>Google Drive folder link<input name="folder" type="url" placeholder="https://drive.google.com/drive/folders/..." value="'+esc(prefs.folder||'')+'"></label><button class="primary wide" type="submit">Save settings</button></form><div class="actions">'+folderLink()+'</div></section><section class="card"><h2>Encrypted backup</h2><p class="sub">Payment data and Drive links are stored on this device. Export an encrypted backup and upload it to your Drive folder. Linked Drive files remain in Drive; they are not copied into the backup.</p><button class="primary wide" id="backup">Export encrypted backup</button><label>Restore a backup<input type="file" id="restore" accept=".json,application/json"></label><p class="sub">Back up after each update. Browser storage can be cleared. Keep the backup password safe.</p></section><section class="card"><h2>App updates</h2><p class="sub">Version 2.3.0</p><button class="secondary wide" id="update">Check for updates</button></section>';
 $('#decimalToggle').onchange=async e=>{try{await savePrefs({...prefs,showDecimals:e.target.checked});toast('Display preference saved.')}catch{e.target.checked=prefs.showDecimals===true;toast('Unable to save preference.')}};$('#prefForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),folder=String(f.get('folder')).trim();if(folder&&!validDrive(folder)){toast('Enter a valid Google Drive folder link.');return}try{await savePrefs({...prefs,project:String(f.get('project')).trim(),folder});render();toast('Settings saved.')}catch{toast('Unable to save settings.')}};$('#backup').onclick=exportBackup;$('#restore').onchange=e=>restoreBackup(e.target.files[0]);$('#update').onclick=async()=>{try{const reg=await navigator.serviceWorker.getRegistration();if(!reg){toast('Update check requires HTTPS or localhost.');return}await reg.update();if(reg.waiting){sessionStorage.setItem('hisab-update','1');reg.waiting.postMessage('SKIP_WAITING');toast('Applying update…')}else toast('No downloaded update available. Check again shortly.')}catch{toast('Update check failed. Try when online.')}}}
if('serviceWorker' in navigator){let refreshed=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!refreshed&&navigator.serviceWorker.controller&&sessionStorage.getItem('hisab-update')){refreshed=true;sessionStorage.removeItem('hisab-update');location.reload()}});navigator.serviceWorker.register('./sw.js').catch(()=>{})}
init().catch(e=>{$('#main').innerHTML='<div class="card">Could not open local storage. Use a supported browser and ensure storage is enabled.</div>';console.error(e)});
