/* On Your Call – booking server for Google Sheets. Paste this whole file into Extensions › Apps Script. */
var OYC_ADMIN_PIN = '1234';   // <-- CHANGE THIS to your admin password, keep the quotes
var OYC_BOOKING_EMAIL = 'onyourcall365@gmail.com';   // every new booking is emailed here

/* OYC shared booking logic. Runs in the browser (demo mode) AND in Google Apps Script. */
function oycDigits(p){return String(p||'').replace(/\D/g,'').slice(-10)}
function oycNow(){return new Date().toISOString()}
function oycErr(m){return {ok:false,error:m}}
function oycOk(d,dirty){return {ok:true,data:d,dirty:dirty||[]}}
function oycPub(b){var c=JSON.parse(JSON.stringify(b));return c}
function oycForPartner(b){var c=oycPub(b);delete c.otp;return c}
function oycPartnerSafe(p){var c=JSON.parse(JSON.stringify(p));delete c.pin;return c}
function oycHist(b,s,by){b.history=b.history||[];b.history.push({s:s,t:oycNow(),by:by||''});b.status=s;b.updated=oycNow()}

function oycHandle(db,req){
  db.bookings=db.bookings||[];db.partners=db.partners||[];db.settings=db.settings||{};db.devices=db.devices||[];db._notify=[];db.tracking=db.tracking||{};
  function areaOf(b){var p=String(b.address||'').split(',').map(function(x){return x.trim()}).filter(Boolean);return p.length>2?p.slice(-3,-1).join(', '):(p.slice(-2).join(', ')||'Hyderabad')}
  function zoneHit(p,b){var z=String(p.zone||'').toLowerCase().split(/[,\/;]| and /).map(function(x){return x.trim()}).filter(function(x){return x.length>2&&x!=='hyderabad'&&x!=='secunderabad'});
    if(!z.length)return true;var a=(String(b.address||'')+' '+String(b.landmark||'')).toLowerCase();return z.some(function(t){return a.indexOf(t)>=0})}
  function skillHit(p,b){var AC=/ac & (appliance repair|repair services)/g,sk=String(p.skills||'').toLowerCase().replace(AC,'ac-repair');return String(b.category||'').toLowerCase().replace(AC,'ac-repair').split(',').some(function(c){c=c.trim();return c&&sk.indexOf(c)>=0})}
  function fits(p,b){return p.status==='Active'&&skillHit(p,b)&&zoneHit(p,b)}
  function openOut(b){return {id:b.id,status:b.status,category:b.category,items:(b.items||[]).map(function(i){return {name:i.name,qty:i.qty,price:i.price}}),total:b.total,date:b.date,slot:b.slot,area:areaOf(b),created:b.created}}
  function trackOut(b){var t=db.tracking[b.id];return {id:b.id,status:b.status,partnerName:b.partnerName,partnerPhone:b.partnerPhone,lat:b.lat,lng:b.lng,address:b.address,loc:(b.status==='On the way'&&t)?t:null}}
  function note(role,key,title,body,url){if(key)db._notify.push({role:role,key:String(key),title:title,body:body,url:url||''})}
  function svcs(b){return (b.items||[]).map(function(i){return i.name}).join(', ')}
  function when(b){var p=String(b.date||'').split('-'),M=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];return (p.length===3?(+p[2])+' '+M[+p[1]-1]:(b.date||''))+(b.slot?', '+b.slot:'')}
  var CUST='https://onyourcall.in/',PART='https://onyourcall.in/oyc-partner';
  function custNote(b,s,by){var m={'Assigned':['Professional assigned',(b.partnerName||'A professional')+' will handle your booking '+b.id+'.'],'Accepted':['Booking confirmed',(b.partnerName||'Your professional')+' confirmed '+svcs(b)+' for '+when(b)+'.'],'On the way':['Professional on the way',(b.partnerName||'Your professional')+' is on the way. Tap to track live.'],'In progress':['Service started','Your '+svcs(b)+' has started.'],'Completed':['Service completed','Thank you for choosing On Your Call! Tap to rate your experience.'],'Cancelled':['Booking cancelled','Booking '+b.id+' has been cancelled.']}[s];if(m)note('customer',oycDigits(b.phone),m[0],m[1],CUST+'#b='+b.id)}
  var S=db.settings,a=req.action;
  if(!S.adminPin)S.adminPin='1234';
  function findB(id){for(var i=0;i<db.bookings.length;i++)if(db.bookings[i].id===id)return db.bookings[i];return null}
  function findP(id){for(var i=0;i<db.partners.length;i++)if(db.partners[i].id===id)return db.partners[i];return null}
  function authPartner(){var ph=oycDigits(req.phone);for(var i=0;i<db.partners.length;i++){var p=db.partners[i];if(oycDigits(p.phone)===ph&&String(p.pin)===String(req.pin))return p}return null}
  function isAdmin(){return String(req.pin||'')===String(S.adminPin)}
  function newId(){var n=1001+db.bookings.length;var id='OYC'+n;while(findB(id)){n++;id='OYC'+n}return id}
  function makeBooking(src,by){
    var b=req.booking||{};
    if(!b.name||oycDigits(b.phone).length!==10)return oycErr('Please enter name and a 10-digit mobile number');
    if(!b.address)return oycErr('Please add the service address');
    if(!b.items||!b.items.length)return oycErr('Please add at least one service');
    var nb={id:newId(),created:oycNow(),source:src,name:String(b.name).slice(0,80),phone:oycDigits(b.phone),
      address:String(b.address).slice(0,300),landmark:String(b.landmark||'').slice(0,120),lat:b.lat||'',lng:b.lng||'',
      category:b.category||'',items:b.items,total:Number(b.total)||0,date:b.date||'',slot:b.slot||'',
      notes:String(b.notes||'').slice(0,500),payMode:b.payMode||'Pay after service',status:'Pending',
      partnerId:'',partnerName:'',partnerPhone:'',otp:String(Math.floor(1000+Math.random()*9000)),
      amountPaid:'',rating:'',review:'',adminNotes:b.adminNotes||'',updated:oycNow(),history:[]};
    oycHist(nb,'Pending',by);db.bookings.push(nb);
    db.partners.forEach(function(p){if(fits(p,nb))note('partner',p.id,'New booking near you',svcs(nb)+' in '+areaOf(nb)+' · '+when(nb)+'. Tap to accept.',PART+'#open')});
    db._emails=db._emails||[];db._emails.push(nb);return oycOk(oycPub(nb),['bookings'])
  }
  switch(a){
  /* ---------- customer ---------- */
  case 'catalog': return oycOk({prices:S.prices||{},off:S.off||{},wa:S.wa||'',fee:S.fee||0,services:db.services||[]});
  case 'createBooking': return makeBooking('App','customer');
  case 'myBookings': {var ph=oycDigits(req.phone);if(ph.length!==10)return oycErr('Login required');
    return oycOk(db.bookings.filter(function(b){return oycDigits(b.phone)===ph}).map(oycPub).reverse())}
  case 'cancelBooking': {var b=findB(req.id);if(!b||oycDigits(b.phone)!==oycDigits(req.phone))return oycErr('Booking not found');
    if(['Pending','Assigned','Accepted'].indexOf(b.status)<0)return oycErr('This booking can no longer be cancelled in the app. Please call us.');
    oycHist(b,'Cancelled','customer');if(b.partnerId)note('partner',b.partnerId,'Job cancelled','The customer cancelled job '+b.id+' ('+svcs(b)+').',PART);return oycOk(oycPub(b),['bookings'])}
  case 'rateBooking': {var b=findB(req.id);if(!b||oycDigits(b.phone)!==oycDigits(req.phone))return oycErr('Booking not found');
    if(b.status!=='Completed')return oycErr('You can rate after the service is completed');
    b.rating=Math.max(1,Math.min(5,Number(req.rating)||5));b.review=String(req.review||'').slice(0,500);b.updated=oycNow();return oycOk(oycPub(b),['bookings'])}
  /* ---------- partner ---------- */
  case 'partnerApply': {var p=req.partner||{},dc=p.docs||{};if(!p.name||oycDigits(p.phone).length!==10||!/^\d{4}$/.test(String(p.pin||'')))return oycErr('Enter name, 10-digit mobile and a 4-digit PIN');
    var adh=String(p.aadhaar||'').replace(/\D/g,'');if(adh.length!==12)return oycErr('Enter your 12-digit Aadhaar number');
    var ph=p.photo||dc.photo||'',af=p.aadhaarFront||dc.aadhaarFront||'',ab=p.aadhaarBack||dc.aadhaarBack||'';
    if(!ph||!af||!ab)return oycErr('Please upload your passport-size photo and both sides of your Aadhaar card');
    for(var i=0;i<db.partners.length;i++)if(oycDigits(db.partners[i].phone)===oycDigits(p.phone))return oycErr('This mobile number is already registered');
    var np={id:'P'+(101+db.partners.length),name:String(p.name).slice(0,80),phone:oycDigits(p.phone),pin:String(p.pin),skills:String(p.skills||''),zone:String(p.zone||''),status:'Pending',online:'no',joined:oycNow(),notes:String(p.notes||'').slice(0,300),aadhaar:adh,photo:ph,aadhaarFront:af,aadhaarBack:ab};
    while(findP(np.id))np.id='P'+(Number(np.id.slice(1))+1);
    db.partners.push(np);return oycOk(oycPartnerSafe(np),['partners'])}
  case 'partnerLogin': {var p=authPartner();if(!p)return oycErr('Wrong mobile number or PIN');
    if(p.status!=='Active')return oycErr(p.status==='Pending'?'Your registration is under review by OYC. We will call you.':'Your account is not active. Please contact OYC.');
    return oycOk(oycPartnerSafe(p))}
  case 'partnerJobs': {var p=authPartner();if(!p||p.status!=='Active')return oycErr('Session expired. Please log in again.');
    return oycOk({partner:oycPartnerSafe(p),jobs:db.bookings.filter(function(b){return b.partnerId===p.id}).map(oycForPartner).reverse(),
      open:db.bookings.filter(function(b){return b.status==='Pending'&&!b.partnerId&&fits(p,b)}).map(openOut).reverse()})}
  case 'partnerOnline': {var p=authPartner();if(!p)return oycErr('Session expired');p.online=req.online?'yes':'no';return oycOk(oycPartnerSafe(p),['partners'])}
  case 'partnerAction': {var p=authPartner();if(!p||p.status!=='Active')return oycErr('Session expired');
    if(req.act==='claim'){var cb=findB(req.id);if(!cb)return oycErr('Job not found');
      if(cb.partnerId||cb.status!=='Pending')return oycErr(cb.partnerId===p.id?'You already have this job':'Sorry, another professional has already taken this job');
      if(!fits(p,cb))return oycErr('This job is not in your services or area');
      cb.partnerId=p.id;cb.partnerName=p.name;cb.partnerPhone=p.phone;oycHist(cb,'Accepted','partner:'+p.name+' (self-accepted)');custNote(cb,'Accepted');
      return oycOk(oycForPartner(cb),['bookings'])}
    var b=findB(req.id);if(!b||b.partnerId!==p.id)return oycErr('Job not found');
    var act=req.act,who='partner:'+p.name;
    if(act==='accept'){if(b.status!=='Assigned')return oycErr('Job is not waiting for acceptance');oycHist(b,'Accepted',who)}
    else if(act==='decline'){if(['Assigned','Accepted'].indexOf(b.status)<0)return oycErr('Cannot decline now');b.partnerId='';b.partnerName='';b.partnerPhone='';oycHist(b,'Pending','declined by '+p.name)}
    else if(act==='onway'){if(b.status!=='Accepted')return oycErr('Accept the job first');oycHist(b,'On the way',who)}
    else if(act==='start'){if(['Accepted','On the way'].indexOf(b.status)<0)return oycErr('Job cannot be started now');
      if(String(req.otp)!==String(b.otp))return oycErr('Wrong start code. Ask the customer for the 4-digit code shown in their OYC app.');oycHist(b,'In progress',who)}
    else if(act==='complete'){if(b.status!=='In progress')return oycErr('Start the job first');b.amountPaid=Number(req.amount)||b.total;b.payMode=req.mode||b.payMode;oycHist(b,'Completed',who)}
    else return oycErr('Unknown action');
    custNote(b,b.status);
    return oycOk(oycForPartner(b),['bookings'])}
  case 'registerPush': {var tok=String(req.token||'');if(tok.length<20)return oycErr('Invalid device');var role=req.role==='partner'?'partner':'customer',key='';
    if(role==='partner'){var p=authPartner();if(!p)return oycErr('Session expired');key=p.id}else{key=oycDigits(req.phone);if(key.length!==10)return oycErr('Login required')}
    db.devices=db.devices.filter(function(d){return d.token!==tok});db.devices.push({token:tok,role:role,key:key,platform:String(req.platform||''),updated:oycNow()});
    return oycOk({ok:1},['devices'])}
  case 'partnerLocation': {var p=authPartner();if(!p||p.status!=='Active')return oycErr('Session expired');var b=findB(req.id);if(!b||b.partnerId!==p.id)return oycErr('Job not found');
    var la=Number(req.lat),ln=Number(req.lng);if(!isFinite(la)||!isFinite(ln)||Math.abs(la)>90||Math.abs(ln)>180)return oycErr('Bad location');
    if(b.status==='On the way'){db.tracking[b.id]={lat:la.toFixed(6),lng:ln.toFixed(6),acc:Math.round(Number(req.acc)||0),at:oycNow()};db._track=b.id}
    return oycOk({status:b.status})}
  case 'trackBooking': {var b=findB(req.id);if(!b||oycDigits(b.phone)!==oycDigits(req.phone))return oycErr('Booking not found');return oycOk(trackOut(b))}
  /* ---------- admin ---------- */
  case 'adminTrack': {if(!isAdmin())return oycErr('Wrong admin PIN');var b=findB(req.id);if(!b)return oycErr('Booking not found');return oycOk(trackOut(b))}
  case 'adminLogin': return isAdmin()?oycOk({ok:1}):oycErr('Wrong admin PIN');
  case 'adminData': {if(!isAdmin())return oycErr('Wrong admin PIN');var st=JSON.parse(JSON.stringify(S));delete st.adminPin;
    return oycOk({bookings:db.bookings.map(oycPub).reverse(),partners:db.partners.map(function(p){return JSON.parse(JSON.stringify(p))}),settings:st,services:db.services||[]})}
  case 'adminCreateBooking': {if(!isAdmin())return oycErr('Wrong admin PIN');return makeBooking(req.booking&&req.booking.source||'WhatsApp','admin')}
  case 'adminUpdateBooking': {if(!isAdmin())return oycErr('Wrong admin PIN');var b=findB(req.id);if(!b)return oycErr('Booking not found');var f=req.fields||{};
    if(f.partnerId!==undefined){if(f.partnerId){var pp=findP(f.partnerId);if(!pp)return oycErr('Partner not found');b.partnerId=pp.id;b.partnerName=pp.name;b.partnerPhone=pp.phone;oycHist(b,'Assigned','admin → '+pp.name);note('partner',pp.id,'New job request',svcs(b)+' · '+when(b)+'. Open the app to accept.',PART);custNote(b,'Assigned')}
      else{b.partnerId='';b.partnerName='';b.partnerPhone='';oycHist(b,'Pending','admin unassigned')}}
    if(f.phone!==undefined){var ph=oycDigits(f.phone).replace(/^(91|0)(?=\d{10}$)/,'');if(ph.length!==10)return oycErr('Enter a valid 10-digit mobile number');if(ph!==oycDigits(b.phone))oycHist(b,'Details updated','admin changed mobile '+b.phone+' → '+ph);b.phone=ph}
    if(f.name!==undefined){f.name=String(f.name).trim();if(!f.name)return oycErr('Customer name cannot be empty');if(f.name!==b.name)oycHist(b,'Details updated','admin changed name '+b.name+' → '+f.name)}
    if(f.items!==undefined){var it=(f.items||[]).map(function(i){return {id:String(i.id||''),name:String(i.name||''),qty:Math.max(1,Math.round(Number(i.qty)||1)),price:Math.max(0,Number(i.price)||0)}}).filter(function(i){return i.name});if(!it.length)return oycErr('A booking needs at least one service');
      if(JSON.stringify(it)!==JSON.stringify(b.items||[]))oycHist(b,'Details updated','admin changed services');b.items=it}
    ['date','slot','address','landmark','notes','adminNotes','total','payMode','name','category','amountPaid','lat','lng'].forEach(function(k){if(f[k]!==undefined)b[k]=f[k]});
    if(f.status&&f.status!==b.status){oycHist(b,f.status,'admin');custNote(b,f.status);if(f.status==='Cancelled'&&b.partnerId)note('partner',b.partnerId,'Job cancelled','Job '+b.id+' ('+svcs(b)+') was cancelled.',PART)}b.updated=oycNow();return oycOk(oycPub(b),['bookings'])}
  case 'adminRefund': {if(!isAdmin())return oycErr('Wrong admin PIN');var b=findB(req.id);if(!b)return oycErr('Booking not found');
    var amt=Math.round(Number(req.amount)||0),max=Number(b.amountPaid)||Number(b.total)||0;
    if(req.undo){if(!b.refundAmount)return oycErr('No refund to remove');oycHist(b,'Refund removed','admin');['refundAmount','refundMode','refundRef','refundReason','refundedAt'].forEach(function(k){b[k]=''});b.updated=oycNow();return oycOk(oycPub(b),['bookings'])}
    if(amt<=0)return oycErr('Enter the refund amount');if(max&&amt>max)return oycErr('Refund cannot be more than '+max);
    if(!req.mode)return oycErr('Choose how the refund was paid');
    b.refundAmount=amt;b.refundMode=String(req.mode);b.refundRef=String(req.ref||'');b.refundReason=String(req.reason||'');b.refundedAt=oycNow();
    oycHist(b,'Refunded ₹'+amt,'admin · '+b.refundMode);
    note('customer',oycDigits(b.phone),'Refund processed','₹'+amt+' has been refunded for booking '+b.id+' via '+b.refundMode+'.',CUST+'#b='+b.id);
    b.updated=oycNow();return oycOk(oycPub(b),['bookings'])}
  case 'adminEditCustomer': {if(!isAdmin())return oycErr('Wrong admin PIN');var old=oycDigits(req.oldPhone),nm=String(req.name||'').trim(),ph=oycDigits(req.phone).replace(/^(91|0)(?=\d{10}$)/,'');
    if(!nm)return oycErr('Customer name cannot be empty');if(ph.length!==10)return oycErr('Enter a valid 10-digit mobile number');
    var list=db.bookings.filter(function(x){return oycDigits(x.phone)===old});if(!list.length)return oycErr('Customer not found');
    list.forEach(function(x){var ch=[];if(x.name!==nm)ch.push('name');if(oycDigits(x.phone)!==ph)ch.push('mobile');
      var open=['Completed','Cancelled'].indexOf(x.status)<0;if(req.address&&(req.allAddr||open)&&x.address!==req.address){x.address=String(req.address);x.landmark=String(req.landmark||'');ch.push('address')}
      if(ch.length){x.name=nm;x.phone=ph;oycHist(x,'Details updated','admin changed customer '+ch.join(', '));x.updated=oycNow()}});
    return oycOk({count:list.length,phone:ph},['bookings'])}
  case 'adminSavePartner': {if(!isAdmin())return oycErr('Wrong admin PIN');var p=req.partner||{};
    if(!p.name||oycDigits(p.phone).length!==10)return oycErr('Partner needs a name and 10-digit mobile');
    var ex=p.id?findP(p.id):null;
    for(var i=0;i<db.partners.length;i++)if(db.partners[i]!==ex&&oycDigits(db.partners[i].phone)===oycDigits(p.phone))return oycErr('Another partner has this mobile number');
    if(!ex){ex={id:'P'+(101+db.partners.length),joined:oycNow(),online:'no'};while(findP(ex.id))ex.id='P'+(Number(ex.id.slice(1))+1);db.partners.push(ex)}
    var wasPending=ex.status==='Pending';ex.name=p.name;ex.phone=oycDigits(p.phone);if(p.aadhaar!==undefined)ex.aadhaar=String(p.aadhaar).replace(/\D/g,'');ex.skills=p.skills||'';ex.zone=p.zone||'';ex.status=p.status||'Active';ex.notes=p.notes||'';
    if(p.pin)ex.pin=String(p.pin);if(!ex.pin)ex.pin='1234';var dc=p.docs||{};['photo','aadhaarFront','aadhaarBack'].forEach(function(k){var v=p[k]||dc[k];if(v)ex[k]=v});
    if(wasPending&&ex.status==='Active')note('partner',ex.id,'Welcome to OYC!','Your partner account is approved. You will now receive job requests.',PART);
    return oycOk(JSON.parse(JSON.stringify(ex)),['partners'])}
  case 'adminSaveSettings': {if(!isAdmin())return oycErr('Wrong admin PIN');var ns=req.settings||{};
    var dirty=['settings'];
    if(db.services&&db.services.length&&(ns.prices||ns.off)){db.services.forEach(function(r){if(ns.prices&&ns.prices[r.id]!==undefined)r.price=String(ns.prices[r.id]);if(ns.off)r.active=ns.off[r.id]?'NO':'YES'});dirty.push('services');delete ns.prices;delete ns.off}
    ['prices','off','wa','fee','commission'].forEach(function(k){if(ns[k]!==undefined)S[k]=ns[k]});
    if(ns.newPin){if(String(ns.newPin).length<4||String(ns.newPin).length>40)return oycErr('Password must be 4–40 characters');S.adminPin=String(ns.newPin)}
    return oycOk({saved:1},dirty)}
  }
  return oycErr('Unknown request')
}

/* ================= Google Sheet storage ================= */
var OYC_TABLES={
  bookings:['id','created','source','status','name','phone','address','landmark','lat','lng','category','items','total','date','slot','notes','payMode','partnerId','partnerName','partnerPhone','otp','amountPaid','rating','review','adminNotes','updated','history','refundAmount','refundMode','refundRef','refundReason','refundedAt'],
  partners:['id','name','phone','pin','skills','zone','status','online','joined','notes','aadhaar','photo','aadhaarFront','aadhaarBack'],
  services:['id','category','subcategory','name','price','duration','details','active'],
  devices:['token','role','key','platform','updated']
};
var OYC_SHEETNAMES={bookings:'Bookings',partners:'Partners',services:'Services',devices:'Devices'};
var OYC_SEED=[{"id":"ac1","category":"AC & Repair Services","subcategory":"AC","name":"Foam-jet AC service","price":"599","duration":"60 mins","details":"Foam-jet cleaning of indoor unit | Filter, coil & drain tray cleaned | Cooling checked after service","active":"YES"},{"id":"ac2","category":"AC & Repair Services","subcategory":"AC","name":"AC less / no cooling repair","price":"299","duration":"Visit","details":"Technician diagnoses the problem | Repair quote shared before any work | Visit charge adjusted in final bill","active":"YES"},{"id":"ac3","category":"AC & Repair Services","subcategory":"AC","name":"AC gas refill & leak check","price":"2800","duration":"90 mins","details":"Leak detection and fixing | Gas top-up as required | Cooling performance test","active":"YES"},{"id":"ac4","category":"AC & Repair Services","subcategory":"AC","name":"Split AC installation","price":"1699","duration":"90 mins","details":"Indoor & outdoor unit mounting | Standard copper piping connection | Demo after installation","active":"YES"},{"id":"ac5","category":"AC & Repair Services","subcategory":"AC","name":"Split AC uninstallation","price":"699","duration":"45 mins","details":"Gas pumped down safely | Indoor & outdoor units removed | Units packed for moving","active":"YES"},{"id":"ac6","category":"AC & Repair Services","subcategory":"Repair","name":"Refrigerator repair","price":"299","duration":"Visit","details":"Not cooling, noise, water leakage | Quote shared before repair | Genuine spare parts on request","active":"YES"},{"id":"ac7","category":"AC & Repair Services","subcategory":"Repair","name":"Washing machine repair","price":"299","duration":"Visit","details":"Not spinning, draining or starting | Top & front load machines | Quote shared before repair","active":"YES"},{"id":"ac8","category":"AC & Repair Services","subcategory":"Repair","name":"Water purifier (RO) service","price":"399","duration":"45 mins","details":"Filter check & cleaning | TDS check | Filter replacement at extra cost","active":"YES"},{"id":"ac9","category":"AC & Repair Services","subcategory":"Repair","name":"Geyser repair","price":"299","duration":"Visit","details":"Not heating, leakage, tripping | Electric & gas geysers | Quote shared before repair","active":"YES"},{"id":"ac10","category":"AC & Repair Services","subcategory":"Repair","name":"Microwave repair","price":"299","duration":"Visit","details":"Not heating or not starting | Solo, grill & convection | Quote shared before repair","active":"YES"},{"id":"el1","category":"Electrician","subcategory":"Switch & socket","name":"Switchboard / socket repair","price":"99","duration":"30 mins","details":"Repair or replace 1 switch / socket | Loose connection fixing | Spare parts at extra cost","active":"YES"},{"id":"el2","category":"Electrician","subcategory":"Fan","name":"Ceiling fan installation","price":"149","duration":"30 mins","details":"Installation of 1 ceiling fan | Old fan removal on request | Speed & wobble check","active":"YES"},{"id":"el3","category":"Electrician","subcategory":"Fan","name":"Fan repair","price":"199","duration":"45 mins","details":"Noise, slow speed, not working | Capacitor replacement at extra cost | Regulator check","active":"YES"},{"id":"el4","category":"Electrician","subcategory":"Lights","name":"Light / tube installation","price":"99","duration":"20 mins","details":"Install 1 light, tube or LED panel | Holder fitting | Wiring check","active":"YES"},{"id":"el5","category":"Electrician","subcategory":"Wiring","name":"MCB / fuse replacement","price":"199","duration":"30 mins","details":"Replace 1 MCB or fuse | Tripping diagnosis | Spare parts at extra cost","active":"YES"},{"id":"el6","category":"Electrician","subcategory":"Inverter","name":"Inverter check-up","price":"349","duration":"45 mins","details":"Battery & connection check | Backup diagnosis | Distilled water top-up","active":"YES"},{"id":"el7","category":"Electrician","subcategory":"Visit","name":"Electrician visit & inspection","price":"149","duration":"Visit","details":"For any other electrical work | Inspection and quote | Visit charge adjusted in final bill","active":"YES"},{"id":"pl1","category":"Plumber","subcategory":"Taps","name":"Tap repair","price":"99","duration":"30 mins","details":"Fix 1 leaking tap | Washer / spindle change | Spare parts at extra cost","active":"YES"},{"id":"pl2","category":"Plumber","subcategory":"Taps","name":"Tap replacement","price":"149","duration":"30 mins","details":"Replace 1 tap or mixer | Old tap removal | Leak check","active":"YES"},{"id":"pl3","category":"Plumber","subcategory":"Leakage","name":"Leakage repair","price":"199","duration":"45 mins","details":"Pipe joint & connection leaks | Sealant application | Quote for concealed leaks","active":"YES"},{"id":"pl4","category":"Plumber","subcategory":"Blockage","name":"Drain blockage removal","price":"249","duration":"45 mins","details":"Sink, basin or bathroom drain | Manual / machine clearing | Flow check after work","active":"YES"},{"id":"pl5","category":"Plumber","subcategory":"Toilet","name":"Toilet flush repair","price":"299","duration":"45 mins","details":"Flush tank repair | Leak fixing | Spare parts at extra cost","active":"YES"},{"id":"pl6","category":"Plumber","subcategory":"Installation","name":"Wash basin installation","price":"499","duration":"60 mins","details":"Installation of 1 wash basin | Waste pipe & tap connection | Leak check","active":"YES"},{"id":"pl7","category":"Plumber","subcategory":"Visit","name":"Plumber visit & inspection","price":"149","duration":"Visit","details":"For any other plumbing work | Inspection and quote | Visit charge adjusted in final bill","active":"YES"},{"id":"cp1","category":"Carpenter","subcategory":"Locks & doors","name":"Door lock repair / replacement","price":"199","duration":"45 mins","details":"Repair or fit 1 lock | Alignment & latch fixing | Lock cost extra","active":"YES"},{"id":"cp2","category":"Carpenter","subcategory":"Furniture","name":"Furniture assembly","price":"349","duration":"60 mins","details":"Bed, wardrobe, table or shelf | Tools brought by professional | Per item","active":"YES"},{"id":"cp3","category":"Carpenter","subcategory":"Furniture","name":"Hinge / drawer channel repair","price":"149","duration":"30 mins","details":"Cupboard hinges & drawer channels | Up to 2 hinges / channels | Spare parts at extra cost","active":"YES"},{"id":"cp4","category":"Carpenter","subcategory":"Installation","name":"Curtain rod installation","price":"199","duration":"30 mins","details":"Drilling & fitting of 1 rod | Brackets fixed securely | Rod cost extra","active":"YES"},{"id":"cp5","category":"Carpenter","subcategory":"Visit","name":"Carpenter visit & inspection","price":"149","duration":"Visit","details":"For any other carpentry work | Inspection and quote | Visit charge adjusted in final bill","active":"YES"},{"id":"cl1","category":"Cleaning","subcategory":"Bathroom","name":"Bathroom intense cleaning","price":"529","duration":"90 mins","details":"Tiles, floor, fittings & mirror | Hard-water stain removal | Per bathroom","active":"YES"},{"id":"cl2","category":"Cleaning","subcategory":"Kitchen","name":"Kitchen deep cleaning","price":"1199","duration":"3 hrs","details":"Cabinets inside-out, slab & sink | Chimney & stove exterior | Grease removal","active":"YES"},{"id":"cl3","category":"Cleaning","subcategory":"Sofa & carpet","name":"Sofa cleaning (3 seats)","price":"699","duration":"60 mins","details":"Vacuum & shampoo cleaning | Stain treatment | Fabric sofas","active":"YES"},{"id":"cl4","category":"Cleaning","subcategory":"Full home","name":"Full home deep cleaning – 1 BHK","price":"3499","duration":"5 hrs","details":"All rooms, kitchen & bathrooms | Floor scrubbing & dusting | Team of professionals","active":"YES"},{"id":"cl5","category":"Cleaning","subcategory":"Full home","name":"Full home deep cleaning – 2 BHK","price":"4499","duration":"6 hrs","details":"All rooms, kitchen & bathrooms | Floor scrubbing & dusting | Team of professionals","active":"YES"},{"id":"cl6","category":"Cleaning","subcategory":"Full home","name":"Full home deep cleaning – 3 BHK","price":"5499","duration":"7 hrs","details":"All rooms, kitchen & bathrooms | Floor scrubbing & dusting | Team of professionals","active":"YES"},{"id":"cl7","category":"Cleaning","subcategory":"Water tank","name":"Water tank cleaning","price":"799","duration":"90 mins","details":"Sludge removal & scrubbing | Disinfection | Up to 1000 litres","active":"YES"},{"id":"pc1","category":"Pest Control","subcategory":"General","name":"Cockroach & ant control","price":"999","duration":"45 mins","details":"Gel & spray treatment | Kitchen & bathrooms | Odourless chemicals","active":"YES"},{"id":"pc2","category":"Pest Control","subcategory":"Termite","name":"Termite control","price":"2499","duration":"2 hrs","details":"Drill-fill-seal treatment | Woodwork inspection | Per 1 BHK","active":"YES"},{"id":"pc3","category":"Pest Control","subcategory":"Bed bugs","name":"Bed bug control","price":"1499","duration":"60 mins","details":"Two-visit treatment | Beds, sofas & curtains | Per 1 BHK","active":"YES"},{"id":"pc4","category":"Pest Control","subcategory":"General","name":"General pest control","price":"899","duration":"45 mins","details":"Spray for crawling insects | All rooms | Per 1 BHK","active":"YES"},{"id":"sw1","category":"Women's Salon & Spa","subcategory":"Waxing","name":"Full arms + full legs waxing","price":"699","duration":"60 mins","details":"Rica / honey wax | Underarms included | Single-use spatulas","active":"YES"},{"id":"sw2","category":"Women's Salon & Spa","subcategory":"Facial & cleanup","name":"Facial cleanup","price":"799","duration":"45 mins","details":"Cleansing, scrub & massage | Mask & toning | Suitable for all skin types","active":"YES"},{"id":"sw3","category":"Women's Salon & Spa","subcategory":"Threading","name":"Eyebrow & upper lip threading","price":"99","duration":"15 mins","details":"Eyebrows & upper lip | Clean thread used | Quick add-on","active":"YES"},{"id":"sw4","category":"Women's Salon & Spa","subcategory":"Mani & pedi","name":"Manicure","price":"499","duration":"40 mins","details":"Nail shaping & cuticle care | Hand scrub & massage | Nail polish","active":"YES"},{"id":"sw5","category":"Women's Salon & Spa","subcategory":"Mani & pedi","name":"Pedicure","price":"599","duration":"50 mins","details":"Foot soak & scrub | Nail & cuticle care | Foot massage","active":"YES"},{"id":"sw6","category":"Women's Salon & Spa","subcategory":"Hair","name":"Hair spa","price":"899","duration":"60 mins","details":"Hair wash & spa cream | Head massage & steam | For all hair lengths","active":"YES"},{"id":"sw7","category":"Women's Salon & Spa","subcategory":"Spa","name":"Swedish massage (60 mins)","price":"1199","duration":"60 mins","details":"Full body relaxing massage | Professional oils | Women therapists","active":"YES"},{"id":"sw8","category":"Women's Salon & Spa","subcategory":"Spa","name":"Deep tissue massage (60 mins)","price":"1399","duration":"60 mins","details":"Firm pressure for muscle stiffness | Professional oils | Women therapists","active":"YES"},{"id":"sm1","category":"Men's Salon & Massage","subcategory":"Haircut","name":"Haircut","price":"249","duration":"30 mins","details":"Haircut by professional barber | Style of your choice | Hair wash on request","active":"YES"},{"id":"sm2","category":"Men's Salon & Massage","subcategory":"Haircut","name":"Haircut + beard","price":"349","duration":"45 mins","details":"Haircut & beard shaping | Trim or clean shave | Aftershave","active":"YES"},{"id":"sm3","category":"Men's Salon & Massage","subcategory":"Beard","name":"Beard grooming","price":"149","duration":"20 mins","details":"Beard trim & shaping | Clean shave option | Aftershave","active":"YES"},{"id":"sm4","category":"Men's Salon & Massage","subcategory":"Hair colour","name":"Hair colour","price":"399","duration":"40 mins","details":"Ammonia-free colour | Application & wash | Colour of your choice","active":"YES"},{"id":"sm5","category":"Men's Salon & Massage","subcategory":"Facial","name":"Face cleanup","price":"499","duration":"40 mins","details":"Cleansing, scrub & massage | Mask | Suitable for all skin types","active":"YES"},{"id":"sm6","category":"Men's Salon & Massage","subcategory":"Massage","name":"Head & shoulder massage","price":"299","duration":"20 mins","details":"Head, neck & shoulders | Oil of your choice | Stress relief","active":"YES"},{"id":"sm7","category":"Men's Salon & Massage","subcategory":"Massage","name":"Full body massage (60 mins)","price":"1199","duration":"60 mins","details":"Full body relaxing massage | Professional oils | Male therapists","active":"YES"},{"id":"pt1","category":"Painting & Waterproofing","subcategory":"Painting","name":"Painting consultation","price":"0","duration":"Visit","details":"Site inspection & measurement | Colour & finish guidance | Written quote","active":"YES"},{"id":"pt2","category":"Painting & Waterproofing","subcategory":"Painting","name":"Room painting (1 room)","price":"2999","duration":"1 day","details":"Wall putty touch-up | 2 coats of paint | Furniture covering","active":"YES"},{"id":"pt3","category":"Painting & Waterproofing","subcategory":"Waterproofing","name":"Waterproofing inspection","price":"0","duration":"Visit","details":"Terrace, wall & bathroom leaks | Moisture check | Written quote","active":"YES"}];
var OYC_JSON=['items','history'];

function oycSheet(name,headers){
  var ss=SpreadsheetApp.getActiveSpreadsheet(),sh=ss.getSheetByName(name);
  if(!sh){sh=ss.insertSheet(name);if(headers){sh.getRange(1,1,1,headers.length).setValues([headers]).setFontWeight('bold');sh.setFrozenRows(1)}}
  return sh;
}
function oycLoad(){
  var db={settings:{}};
  Object.keys(OYC_TABLES).forEach(function(t){
    var h=OYC_TABLES[t],sh=oycSheet(OYC_SHEETNAMES[t],h),n=sh.getLastRow();db[t]=[];
    if(n<2)return;
    var vals=sh.getRange(2,1,n-1,h.length).getDisplayValues();
    vals.forEach(function(r){if(!r[0])return;var o={};h.forEach(function(k,i){var v=r[i];if(OYC_JSON.indexOf(k)>=0){try{v=JSON.parse(v||'[]')}catch(e){v=[]}}o[k]=v});db[t].push(o)});
  });
  var ss=oycSheet('Settings',['key','value']),n=ss.getLastRow();
  if(n>1)ss.getRange(2,1,n-1,2).getValues().forEach(function(r){if(!r[0])return;try{db.settings[r[0]]=JSON.parse(r[1])}catch(e){db.settings[r[0]]=r[1]}});
  return db;
}
function oycSave(db,dirty){
  dirty.forEach(function(t){
    if(t==='settings'){var ss=oycSheet('Settings',['key','value']);ss.getRange(2,1,Math.max(ss.getLastRow(),2),2).clearContent();
      var rows=Object.keys(db.settings).map(function(k){return [k,JSON.stringify(db.settings[k])]});
      if(rows.length)ss.getRange(2,1,rows.length,2).setNumberFormat('@').setValues(rows);return}
    var h=OYC_TABLES[t],sh=oycSheet(OYC_SHEETNAMES[t],h);
    var rows=db[t].map(function(o){return h.map(function(k){var v=o[k];if(OYC_JSON.indexOf(k)>=0)return JSON.stringify(v||[]);return v===undefined||v===null?'':String(v)})});
    sh.getRange(1,1,1,h.length).setValues([h]).setFontWeight('bold');
    if(sh.getLastRow()>1)sh.getRange(2,1,sh.getLastRow()-1,Math.max(h.length,sh.getLastColumn())).clearContent();
    if(rows.length)sh.getRange(2,1,rows.length,h.length).setNumberFormat('@').setValues(rows);
  });
}
function oycOut(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON)}
function doGet(e){return oycOut({ok:true,app:'On Your Call booking server',time:new Date().toISOString()})}
function doPost(e){
  var lock=LockService.getScriptLock();
  try{
    lock.waitLock(20000);
    var req=JSON.parse(e.postData.contents||'{}');
    var db=oycLoad();
    if(OYC_ADMIN_PIN)db.settings.adminPin=OYC_ADMIN_PIN;
    if(!db.services.length){db.services=JSON.parse(JSON.stringify(OYC_SEED));oycSave(db,['services'])}
    if(req.action==='partnerApply'&&req.partner&&req.partner.docs){
      try{oycSaveDocs(req.partner)}catch(de){var miss='NOT SAVED - collect on WhatsApp ('+String(de.message||de).slice(0,60)+')';console.log('docs failed: '+de);
        delete req.partner.docs;req.partner.photo=req.partner.photo||miss;req.partner.aadhaarFront=req.partner.aadhaarFront||miss;req.partner.aadhaarBack=req.partner.aadhaarBack||miss}}
    if(req.action==='trackBooking'||req.action==='adminTrack'){var tc=CacheService.getScriptCache().get('oyc_loc_'+req.id);if(tc)db.tracking={};if(tc)db.tracking[req.id]=JSON.parse(tc)}
    if(req.action==='adminSavePartner'&&req.partner&&req.partner.docs&&String(req.pin||'')===String(db.settings.adminPin)){try{oycSaveDocs(req.partner)}catch(de){delete req.partner.docs;console.log('docs failed: '+de)}}
    var res=oycHandle(db,req);
    if(res.ok&&db._track)CacheService.getScriptCache().put('oyc_loc_'+db._track,JSON.stringify(db.tracking[db._track]),21600);
    if(res.ok&&res.dirty&&res.dirty.length)oycSave(db,res.dirty);
    if(res.ok&&db._emails&&db._emails.length){try{oycBookingEmails(db._emails)}catch(me){console.log('email failed: '+me)}}
    if(res.ok&&db._notify&&db._notify.length){try{if(oycPushSend(db))oycSave(db,['devices'])}catch(pe){console.log('push failed: '+pe)}}
    return oycOut({ok:res.ok,data:res.data,error:res.error});
  }catch(err){return oycOut({ok:false,error:'Server busy, please try again ('+err.message+')'})}
  finally{try{lock.releaseLock()}catch(e){}}
}
function oycSaveDocs(p){
  var docs=p.docs||{};delete p.docs;
  var it=DriveApp.getFoldersByName('OYC Partner Documents'),f=it.hasNext()?it.next():DriveApp.createFolder('OYC Partner Documents');
  ['photo','aadhaarFront','aadhaarBack'].forEach(function(k){var m=String(docs[k]||'').match(/^data:(image\/[a-z+]+);base64,(.+)$/);if(!m)return;
    var file=f.createFile(Utilities.newBlob(Utilities.base64Decode(m[2]),m[1],oycDigits(p.phone)+'-'+String(p.name||'').replace(/\W+/g,'_')+'-'+k+'.jpg'));p[k]=file.getUrl()});
}
/* ================= Push notifications (Firebase Cloud Messaging) =================
   Needs Script property FCM_SERVICE_ACCOUNT = the Firebase service-account JSON (Project settings → Service accounts). */
function oycB64u(x){return Utilities.base64EncodeWebSafe(x).replace(/=+$/,'')}
function oycFcmAuth(){
  var raw=PropertiesService.getScriptProperties().getProperty('FCM_SERVICE_ACCOUNT');if(!raw)return null;
  var sa=JSON.parse(raw),cache=CacheService.getScriptCache(),tok=cache.get('oyc_fcm_token');
  if(tok)return {token:tok,project:sa.project_id};
  var now=Math.floor(Date.now()/1000);
  var head=oycB64u(JSON.stringify({alg:'RS256',typ:'JWT'})),claim=oycB64u(JSON.stringify({iss:sa.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600}));
  var sig=oycB64u(Utilities.computeRsaSha256Signature(head+'.'+claim,sa.private_key));
  var r=UrlFetchApp.fetch('https://oauth2.googleapis.com/token',{method:'post',payload:{grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:head+'.'+claim+'.'+sig},muteHttpExceptions:true});
  var j=JSON.parse(r.getContentText());if(!j.access_token)throw new Error('FCM auth: '+r.getContentText());
  cache.put('oyc_fcm_token',j.access_token,3000);return {token:j.access_token,project:sa.project_id};
}
function oycPushSend(db){
  var auth=oycFcmAuth();if(!auth)return false;var reqs=[],toks=[];
  db._notify.forEach(function(n){db.devices.filter(function(d){return d.role===n.role&&String(d.key)===n.key}).forEach(function(d){
    toks.push(d.token);
    reqs.push({url:'https://fcm.googleapis.com/v1/projects/'+auth.project+'/messages:send',method:'post',contentType:'application/json',muteHttpExceptions:true,headers:{Authorization:'Bearer '+auth.token},
      payload:JSON.stringify({message:{token:d.token,notification:{title:n.title,body:n.body},data:{url:n.url||''},android:{priority:'high',notification:{sound:'default'}},apns:{payload:{aps:{sound:'default'}}}}})})})});
  if(!reqs.length)return false;
  var res=UrlFetchApp.fetchAll(reqs),dead={};
  res.forEach(function(r,i){var c=r.getResponseCode();if(c===404||(c===400&&/UNREGISTERED|INVALID_ARGUMENT/.test(r.getContentText())))dead[toks[i]]=1});
  if(Object.keys(dead).length){db.devices=db.devices.filter(function(d){return !dead[d.token]});return true}
  return false;
}
/* ================= Booking emails ================= */
function oycEsc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function oycBookingEmails(list){
  if(typeof OYC_BOOKING_EMAIL==='undefined'||!OYC_BOOKING_EMAIL)return;
  list.forEach(function(b){
    var items=(b.items||[]).map(function(i){return '<tr><td style="padding:6px 0">'+oycEsc(i.name)+' × '+oycEsc(i.qty)+'</td><td style="padding:6px 0;text-align:right">'+(i.price?'₹'+Number(i.price*i.qty).toLocaleString('en-IN'):'Inspection')+'</td></tr>'}).join('');
    var map=(b.lat&&b.lng)?'https://www.google.com/maps?q='+b.lat+','+b.lng:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(b.address+', Hyderabad');
    var wa='https://wa.me/91'+oycDigits(b.phone);
    var row=function(k,v){return '<tr><td style="padding:5px 12px 5px 0;color:#777;vertical-align:top;white-space:nowrap">'+k+'</td><td style="padding:5px 0">'+v+'</td></tr>'};
    var html='<div style="font-family:Arial,sans-serif;max-width:560px;color:#111">'+
      '<div style="background:#000;color:#f0d79f;padding:16px 20px;border-radius:12px 12px 0 0"><b style="font-size:18px">New booking '+oycEsc(b.id)+'</b><div style="color:#ccc;font-size:13px">On Your Call · '+oycEsc(b.source)+' · '+new Date(b.created).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+'</div></div>'+
      '<div style="border:1px solid #eee;border-top:0;padding:16px 20px;border-radius:0 0 12px 12px"><table style="font-size:14px;border-collapse:collapse">'+
      row('Customer','<b>'+oycEsc(b.name)+'</b>')+row('Mobile','<a href="tel:+91'+oycDigits(b.phone)+'">'+oycEsc(b.phone)+'</a> · <a href="'+wa+'">WhatsApp</a>')+
      row('Date & time','<b>'+oycEsc(b.date)+', '+oycEsc(b.slot)+'</b>')+row('Address',oycEsc(b.address)+(b.landmark?'<br><span style="color:#777">Landmark: '+oycEsc(b.landmark)+'</span>':'')+'<br><a href="'+map+'">Open in Google Maps</a>')+
      row('Category',oycEsc(b.category))+row('Payment',oycEsc(b.payMode))+(b.notes?row('Customer note',oycEsc(b.notes)):'')+row('Start code',oycEsc(b.otp))+'</table>'+
      '<table style="width:100%;font-size:14px;border-collapse:collapse;margin-top:12px;border-top:1px solid #eee">'+items+'<tr><td style="padding:8px 0;border-top:1px solid #eee"><b>Total</b></td><td style="padding:8px 0;border-top:1px solid #eee;text-align:right"><b>₹'+Number(b.total||0).toLocaleString('en-IN')+'</b></td></tr></table>'+
      '<p style="margin:16px 0 0"><a href="https://onyourcall.in/oyc-admin" style="background:#c89b3c;color:#111;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold">Open admin panel to assign</a></p></div></div>';
    MailApp.sendEmail({to:OYC_BOOKING_EMAIL,subject:'New OYC booking '+b.id+' – '+(b.items||[]).map(function(i){return i.name}).join(', ')+' – '+b.date+' '+b.slot,htmlBody:html,name:'On Your Call Bookings'});
  });
}
/* Send yourself a test: put your phone number in, select testPush and Run. */
function testPush(){var db=oycLoad();db._notify=[];
  db.devices.forEach(function(d){db._notify.push({role:d.role,key:String(d.key),title:'OYC test',body:'Push notifications are working!',url:''})});oycPushSend(db);console.log('Sent to '+db.devices.length+' device(s)')}
/* Run this once from the editor (select "setup" and press Run) to create the sheets. */
function setup(){var db=oycLoad();if(!db.services.length)db.services=JSON.parse(JSON.stringify(OYC_SEED));oycSave(db,['bookings','partners','services','devices']);DriveApp.getRootFolder();UrlFetchApp.getRequest('https://fcm.googleapis.com');MailApp.getRemainingDailyQuota();}
