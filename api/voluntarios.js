const REQUIRED=[1,2,3,4,5,6,8,9,10,12,14,17,18,20];
const REMOVED_V2=[1,2,3,4,8,11];
const REMOVED_V3=[2,3,4,8,11];
const MINISTRIES=["Acolhimento","Apoio Operacional","Comunicação","Decoração","Intercessão","IBC Kids","Projeto Viver","Chá com Elas","Seja Homem"];
module.exports=async function(req,res){
res.setHeader('Cache-Control','no-store');
if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({ok:false});}
const origin=req.headers.origin;
if(origin){try{if(new URL(origin).host!==req.headers.host)return res.status(403).json({ok:false});}catch{return res.status(403).json({ok:false});}}
if(!String(req.headers['content-type']||'').startsWith('application/json'))return res.status(415).json({ok:false});
let d;try{d=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{return res.status(400).json({ok:false});}
const removed=d?.version===3?REMOVED_V3:d?.version===2?REMOVED_V2:[];
if(!d||d.consent!==true||!Array.isArray(d.answers)||d.answers.length!==20||!d.answers.every(v=>typeof v==='string'&&v.length<=1500)||typeof d.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(d.id)||REQUIRED.filter(n=>!removed.includes(n)).some(n=>!d.answers[n-1].trim())||(d.answers[5]==='Sim'&&!d.answers[6].trim())||d.website)return res.status(400).json({ok:false,error:'invalid'});
if(d.version===2||d.version===3){
const selected=d.answers[9].split(', ').map(v=>v.trim());if(!selected.length||selected.some(v=>!MINISTRIES.includes(v)))return res.status(400).json({ok:false,error:'invalid'});
// Keep the existing spreadsheet column order and Apps Script required-field contract.
for(const n of removed)d.answers[n-1]='Não coletado';
if(d.answers[5]!=='Sim')d.answers[6]='';
}
const url=process.env.GOOGLE_SCRIPT_URL,secret=process.env.INTEGRATION_SECRET;
if(!url||!secret)return res.status(503).json({ok:false,error:'unavailable'});
try{
const u=new URL(url);if(u.origin!=='https://script.google.com'||!u.pathname.endsWith('/exec'))throw Error('config');
const r=await fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:d.id,answers:d.answers.map(v=>v.trim()),consent:true,secret}),signal:AbortSignal.timeout(20000)});
if(!r.ok)throw Error('upstream');
const result=await r.json();
if(result.ok!==true){console.warn('Volunteer integration rejected:',result.error==='unauthorized'?'authorization':'processing');return res.status(502).json({ok:false,error:'upstream'});}
return res.status(200).json({ok:true,notified:result.notified===true,duplicate:result.duplicate===true});
}catch{console.warn('Volunteer integration unavailable');return res.status(502).json({ok:false,error:'upstream'});}
};