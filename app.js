/*
  How this works:
  - Two phones each open this same site and get/set a short "ID".
  - To call someone, you send a WebRTC "offer" addressed to their ID.
  - Firebase Realtime Database is just the mailbox that carries that
    small setup message from one phone to the other (it never carries
    your actual audio/video — that goes directly between the two phones
    once connected).
  - STUN + TURN servers below let the connection work even when both
    phones are on completely different networks (home wifi, mobile data,
    behind routers, etc), not just the same wifi.
*/

// Free public STUN + TURN (OpenRelay project) so calls work across
// different networks. For serious/production use, get your own TURN
// credentials (e.g. metered.ca, Twilio, Xirsys) — see README "Step 5".
const ICE_SERVERS = [
  { urls: "stun:stun.relay.metered.ca:80" },
  { urls: "turn:global.relay.metered.ca:80", username: "openrelayproject", credential: "openrelayproject" },
  { urls: "turn:global.relay.metered.ca:443", username: "openrelayproject", credential: "openrelayproject" },
  { urls: "turn:global.relay.metered.ca:443?transport=tcp", username: "openrelayproject", credential: "openrelayproject" }
];

let db = null;
let myListenerRef = null;
let myId = randomId();
let pc = null;
let localStream = null;
let callTimerInt = null;
let seconds = 0;
let currentPeer = null;
let currentType = 'audio';
let isCaller = false;
let muted = false;
let camOn = true;
let speakerOn = false;
let historyEntries = [];

function randomId(){
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for(let i=0;i<4;i++) s += chars[Math.floor(Math.random()*chars.length)];
  return s;
}
function initials(id){ return id.slice(0,2).toUpperCase(); }
function fmt(s){ const m=Math.floor(s/60).toString().padStart(2,'0'); const sec=(s%60).toString().padStart(2,'0'); return `${m}:${sec}`; }

document.getElementById('my-id-display').textContent = myId;

/* ---------------- Firebase init ---------------- */

function initFirebase(){
  if(typeof firebaseConfig === 'undefined' || firebaseConfig.apiKey.startsWith('PASTE_')){
    setStatus('⚠️ Edit firebase-config.js first — see README.md');
    return;
  }
  try{
    firebase.initializeApp(firebaseConfig);
    db = firebase.database();
    document.getElementById('conn-dot').classList.add('live');
    setStatus('Listening for calls…');
    listenForMe();
  }catch(e){
    setStatus('⚠️ Firebase config looks invalid — check firebase-config.js');
    console.error(e);
  }
}

function listenForMe(){
  if(myListenerRef) myListenerRef.off();
  myListenerRef = db.ref(`calls/${myId}`);
  myListenerRef.on('child_added', (snap) => {
    const msg = snap.val();
    handleSignal(msg);
    snap.ref.remove().catch(()=>{});
  });
}

function editMyId(){
  const val = prompt('Set your ID (letters/numbers, no spaces):', myId);
  if(val && val.trim()){
    myId = val.trim().toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8) || myId;
    document.getElementById('my-id-display').textContent = myId;
    if(db) listenForMe();
  }
}

function setStatus(msg){ document.getElementById('home-status').textContent = msg; }

function showView(id){
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function buildWaveform(){
  const wf = document.getElementById('waveform');
  wf.innerHTML = '';
  for(let i=0;i<20;i++){ const bar=document.createElement('span'); bar.style.animationDelay=(i*0.06)+'s'; wf.appendChild(bar); }
}
buildWaveform();

function addHistory(peer, type, direction){
  historyEntries.unshift({ peer, type, direction, time: new Date() });
  renderHistory();
}

function renderHistory(){
  const list = document.getElementById('history-list');
  list.innerHTML = historyEntries.length ? '<div class="section-label">Recent</div>' : '';
  historyEntries.slice(0,12).forEach(h => {
    const row = document.createElement('div');
    row.className = 'hist-row';
    const timeStr = h.time.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
    row.innerHTML = `
      <div class="avatar">${initials(h.peer)}</div>
      <div class="hist-info">
        <div class="name">${h.peer}</div>
        <div class="meta">${h.direction === 'out' ? 'Outgoing' : 'Incoming'} ${h.type} · ${timeStr}</div>
      </div>
      <div class="hist-icon">
        ${h.type === 'video'
          ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M15 8l5-3v14l-5-3M3 6h11a1 1 0 011 1v10a1 1 0 01-1 1H3a1 1 0 01-1-1V7a1 1 0 011-1z" fill="currentColor"/></svg>'
          : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1 1 .4 2 .7 2.9a2 2 0 01-.5 2.1L8 10a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.5c.9.4 1.9.6 2.9.7a2 2 0 011.7 2z" fill="currentColor"/></svg>'}
      </div>`;
    list.appendChild(row);
  });
}

/* ---------------- Signaling ---------------- */

function sendSignal(targetId, kind, payload){
  if(!db) return;
  db.ref(`calls/${targetId}`).push({ from: myId, kind, payload: payload || null, ts: Date.now() }).catch(e => console.error('signal send failed', e));
}

async function handleSignal(msg){
  if(!msg) return;
  if(msg.kind === 'offer'){
    if(pc){ sendSignal(msg.from, 'busy', {}); return; }
    await acceptIncoming(msg.from, msg.payload.callType, msg.payload.sdp);
  } else if(msg.kind === 'answer'){
    if(pc && pc.signalingState === 'have-local-offer'){
      await pc.setRemoteDescription(new RTCSessionDescription(msg.payload.sdp));
      onConnected();
    }
  } else if(msg.kind === 'candidate'){
    if(pc){ try{ await pc.addIceCandidate(new RTCIceCandidate(msg.payload.candidate)); }catch(e){} }
  } else if(msg.kind === 'hangup'){
    if(currentPeer === msg.from){ teardownCall(); showView('view-home'); setStatus(`${msg.from} ended the call`); setTimeout(()=>setStatus('Listening for calls…'), 2500); }
  } else if(msg.kind === 'busy'){
    if(currentPeer === msg.from){ teardownCall(); showView('view-home'); setStatus(`${msg.from} is on another call`); setTimeout(()=>setStatus('Listening for calls…'), 2500); }
  }
}

/* ---------------- Media / Peer connection ---------------- */

async function getLocalStream(type){
  const constraints = { audio: true, video: type === 'video' };
  localStream = await navigator.mediaDevices.getUserMedia(constraints);
  if(type === 'video') document.getElementById('local-video').srcObject = localStream;
  return localStream;
}

function createPeerConnection(){
  pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  pc.onicecandidate = (e) => { if(e.candidate) sendSignal(currentPeer, 'candidate', { candidate: e.candidate.toJSON() }); };
  pc.ontrack = (e) => {
    const stream = e.streams[0];
    if(currentType === 'video'){
      const v = document.getElementById('remote-video');
      v.srcObject = stream; v.style.display = 'block';
      document.getElementById('video-remote-avatar').style.display = 'none';
    } else {
      document.getElementById('remote-audio').srcObject = stream;
    }
  };
  pc.onconnectionstatechange = () => {
    if(['disconnected','failed','closed'].includes(pc.connectionState) && currentPeer){
      teardownCall(); showView('view-home');
      setStatus('Call disconnected'); setTimeout(()=>setStatus('Listening for calls…'), 2500);
    }
  };
}

/* ---------------- Outgoing call ---------------- */

function callFromDial(type){
  if(!db){ setStatus('⚠️ Set up firebase-config.js first'); return; }
  const val = document.getElementById('dial-input').value.trim().toUpperCase();
  if(!val){ document.getElementById('dial-input').focus(); return; }
  if(val === myId){ setStatus("That's your own ID"); setTimeout(()=>setStatus('Listening for calls…'), 2000); return; }
  startOutgoingCall(val, type);
}

async function startOutgoingCall(targetId, type){
  currentPeer = targetId; currentType = type; isCaller = true; seconds = 0; muted = false; camOn = true;

  document.getElementById('ringing-tag').textContent = type === 'video' ? 'Video calling…' : 'Audio calling…';
  document.getElementById('ringing-name').textContent = targetId;
  document.getElementById('ringing-avatar').textContent = initials(targetId);
  document.getElementById('ringing-sub').textContent = 'Waiting to connect…';
  showView('view-ringing');

  try{
    createPeerConnection();
    const stream = await getLocalStream(type);
    stream.getTracks().forEach(t => pc.addTrack(t, stream));
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    sendSignal(targetId, 'offer', { sdp: offer, callType: type });
    addHistory(targetId, type, 'out');
  }catch(e){
    document.getElementById('ringing-sub').textContent = 'Camera/mic permission needed';
  }
}

function cancelOutgoing(){
  if(currentPeer) sendSignal(currentPeer, 'hangup', {});
  teardownCall();
  showView('view-home');
}

/* ---------------- Incoming call (auto-answer) ---------------- */

async function acceptIncoming(fromId, type, offerSdp){
  currentPeer = fromId; currentType = type; isCaller = false; seconds = 0; muted = false; camOn = true;
  addHistory(fromId, type, 'in');

  try{
    createPeerConnection();
    await pc.setRemoteDescription(new RTCSessionDescription(offerSdp));
    const stream = await getLocalStream(type);
    stream.getTracks().forEach(t => pc.addTrack(t, stream));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    sendSignal(fromId, 'answer', { sdp: answer });
    openCallScreen(fromId, type);
    onConnected();
  }catch(e){
    sendSignal(fromId, 'busy', {});
    teardownCall();
  }
}

/* ---------------- Call screen lifecycle ---------------- */

function openCallScreen(peerId, type){
  if(type === 'audio'){
    document.getElementById('audio-name').textContent = peerId;
    document.getElementById('audio-avatar').textContent = initials(peerId);
    document.getElementById('audio-status').textContent = 'Connecting…';
    document.getElementById('audio-timer').textContent = '00:00';
    showView('view-audio');
  } else {
    document.getElementById('video-name').textContent = peerId;
    document.getElementById('video-remote-avatar').textContent = initials(peerId);
    document.getElementById('video-remote-avatar').style.display = 'flex';
    document.getElementById('remote-video').style.display = 'none';
    document.getElementById('video-timer').textContent = '00:00';
    showView('view-video');
  }
}

function onConnected(){
  if(isCaller) openCallScreen(currentPeer, currentType);
  if(currentType === 'audio') document.getElementById('audio-status').textContent = 'Connected';
  clearInterval(callTimerInt);
  seconds = 0;
  callTimerInt = setInterval(() => {
    seconds++;
    const t = fmt(seconds);
    document.getElementById('audio-timer').textContent = t;
    document.getElementById('video-timer').textContent = t;
  }, 1000);
}

function endCall(){
  if(currentPeer) sendSignal(currentPeer, 'hangup', {});
  teardownCall();
  showView('view-home');
}

function teardownCall(){
  clearInterval(callTimerInt);
  if(localStream){ localStream.getTracks().forEach(t => t.stop()); localStream = null; }
  if(pc){ pc.close(); pc = null; }
  currentPeer = null;
  document.getElementById('remote-audio').srcObject = null;
  const rv = document.getElementById('remote-video');
  rv.srcObject = null; rv.style.display = 'none';
  document.getElementById('video-remote-avatar').style.display = 'flex';
  document.getElementById('local-video').srcObject = null;
}

/* ---------------- In-call controls ---------------- */

function toggleMute(){
  muted = !muted;
  document.getElementById('mute-btn')?.classList.toggle('on', muted);
  document.getElementById('v-mute-btn')?.classList.toggle('on', muted);
  if(localStream) localStream.getAudioTracks().forEach(t => t.enabled = !muted);
}
function toggleSpeaker(){ speakerOn = !speakerOn; document.getElementById('speaker-btn').classList.toggle('on', speakerOn); }
function toggleCamera(){
  camOn = !camOn;
  document.getElementById('cam-btn').classList.toggle('on', !camOn);
  if(localStream) localStream.getVideoTracks().forEach(t => t.enabled = camOn);
}

/* ---------------- Clock ---------------- */
function updateClock(){
  const now = new Date(); let h = now.getHours(); const m = now.getMinutes().toString().padStart(2,'0');
  h = h % 12 || 12;
  document.getElementById('clock').textContent = `${h}:${m}`;
}
updateClock();
setInterval(updateClock, 30000);

/* ---------------- Start ---------------- */
initFirebase();
