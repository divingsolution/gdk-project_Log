const crypto=require('node:crypto');
const equal=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y);};
module.exports=async(req,res)=>{
res.setHeader('Cache-Control','no-store');
const password=process.env.GDK_ADMIN_PASSWORD,secret=process.env.GDK_SESSION_SECRET;
if(!password||!secret)return res.status(503).json({authenticated:false,message:'관리자 설정을 완료해 주세요.'});
const sign=v=>crypto.createHmac('sha256',secret).update(v).digest('hex');
const cookie=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('gdk_admin='))?.slice(10)||'';
const [expires,signature]=cookie.split('.');
const authenticated=Number(expires)>Date.now()&&equal(signature||'',sign(expires||''));
if(req.method==='GET')return res.json({authenticated});
if(req.method!=='POST')return res.status(405).end();
if(req.headers.origin&&req.headers.origin!=='https://'+req.headers.host)return res.status(403).end();
let body;try{body=typeof req.body==='string'?JSON.parse(req.body||'{}'):req.body||{};}catch{return res.status(400).end();}
if(body.action==='logout'){res.setHeader('Set-Cookie','gdk_admin=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0');return res.json({authenticated:false});}
if(!equal(body.password||'',password)){await new Promise(r=>setTimeout(r,1200));return res.status(401).json({authenticated:false,message:'비밀번호가 맞지 않습니다.'});}
const expiry=String(Date.now()+7200000);
res.setHeader('Set-Cookie',`gdk_admin=${expiry}.${sign(expiry)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=7200`);
res.json({authenticated:true});
};
