const express = require('express');
const http = require('http');
const path = require('path');
const { WebSocketServer, WebSocket } = require('ws');
const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
const rooms = new Map();
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_req,res)=>res.json({ok:true,rooms:rooms.size}));
server.on('upgrade',(req,socket,head)=>{if(req.url!=='/ws'){socket.destroy();return;}wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));});
const code=()=>Math.random().toString(36).slice(2,8).toUpperCase();
const clean=s=>String(s||'').replace(/[<>\u0000-\u001f]/g,'').slice(0,180);
function broadcast(room,msg,except=null){const data=JSON.stringify(msg);for(const p of room.players.values())if(p.ws!==except&&p.ws.readyState===WebSocket.OPEN)p.ws.send(data);}
function snapshot(room){return [...room.players.values()].map(({ws,...p})=>p);}
function detach(client){if(!client.room)return;const r=rooms.get(client.room);if(!r){client.room=null;return;}r.players.delete(client.id);broadcast(r,{type:'left',id:client.id});if(!r.players.size)rooms.delete(client.room);else broadcast(r,{type:'state',players:snapshot(r)});client.room=null;}
wss.on('connection',ws=>{
 const c={ws,id:Math.random().toString(36).slice(2,11),room:null};
 ws.on('message',buf=>{let m;try{m=JSON.parse(buf.toString());}catch{return;}if(!m||typeof m.type!=='string')return;
  if(m.type==='create'){detach(c);let k=code();while(rooms.has(k))k=code();const r={mode:['open','coop','pvp'].includes(m.mode)?m.mode:'open',players:new Map()};rooms.set(k,r);c.room=k;const p={id:c.id,name:clean(m.name)||'플레이어',x:100,z:100,y:0,yaw:0,car:false,speed:0,ws};r.players.set(c.id,p);ws.send(JSON.stringify({type:'created',id:c.id,code:k,mode:r.mode,players:snapshot(r)}));return;}
  if(m.type==='join'){detach(c);const k=clean(m.code).toUpperCase(),r=rooms.get(k);if(!r){ws.send(JSON.stringify({type:'error',message:'방을 찾을 수 없어요.'}));return;}if(r.players.size>=8){ws.send(JSON.stringify({type:'error',message:'방이 가득 찼어요. (최대 8명)'}));return;}c.room=k;const p={id:c.id,name:clean(m.name)||'플레이어',x:100,z:100,y:0,yaw:0,car:false,speed:0,ws};r.players.set(c.id,p);ws.send(JSON.stringify({type:'joined',id:c.id,code:k,mode:r.mode,players:snapshot(r)}));broadcast(r,{type:'state',players:snapshot(r)},ws);return;}
  if(!c.room)return;const r=rooms.get(c.room),p=r&&r.players.get(c.id);if(!p)return;
  if(m.type==='move'){p.x=Number.isFinite(m.x)?Math.max(-10000,Math.min(10000,m.x)):p.x;p.y=Number.isFinite(m.y)?Math.max(-100,Math.min(100,m.y)):0;p.z=Number.isFinite(m.z)?Math.max(-10000,Math.min(10000,m.z)):p.z;p.yaw=Number.isFinite(m.yaw)?m.yaw:p.yaw;p.car=!!m.car;p.speed=Number.isFinite(m.speed)?Math.max(0,Math.min(20,m.speed)):0;broadcast(r,{type:'state',players:snapshot(r)},ws);}
  else if(m.type==='chat'){const t=clean(m.text);if(t)broadcast(r,{type:'chat',name:p.name,text:t});}
  else if(m.type==='leave')detach(c);
 });
 ws.on('close',()=>detach(c));ws.on('error',()=>detach(c));
});
const port=process.env.PORT||10000;server.listen(port,'0.0.0.0',()=>console.log('MaloBay multiplayer server listening on '+port));
