import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  collection,
  addDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyA79APeugvTIMVVuJhNoggx5S45o---Ijg",
  authDomain: "share-6ef88.firebaseapp.com",
  projectId: "share-6ef88",
  storageBucket: "share-6ef88.firebasestorage.app",
  messagingSenderId: "452780107550",
  appId: "1:452780107550:web:e1fb8ab100f28dedf80b0f",
  measurementId: "G-21TTP2CCJB"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

/* ---------------- WEBRTC ---------------- */
const rtcConfig = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" }
  ]
};

const pc = new RTCPeerConnection(rtcConfig);

const localVideo  = document.getElementById("localVideo");
const remoteVideo = document.getElementById("remoteVideo");

let localStream;
let roomRef;

/* Remote stream */
pc.ontrack = (event) => {
  event.streams[0].getTracks().forEach(track => {
    remoteVideo.srcObject = event.streams[0];
  });
};

/* ---------------- CREATE ROOM ---------------- */
document.getElementById("createBtn").onclick = async () => {
  // Screen capture
  localStream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: false
  });

  localVideo.srcObject = localStream;
  localStream.getTracks().forEach(track =>
    pc.addTrack(track, localStream)
  );

  // Create room
  roomRef = doc(collection(db, "rooms"));

  const roomId = roomRef.id;
  document.getElementById("roomId").innerText = roomId;
  
  // ---------------- UI UPDATES ----------------
  const shareLink = window.location.origin + window.location.pathname + "?room=" + roomId;
  document.getElementById("shareLinkInput").value = shareLink;
  
  // Activate Creator Dashboard
  document.body.classList.add("sharing-active");
  
  // Generate QR
  document.getElementById("qrCode").innerHTML = "";
  new QRCode(document.getElementById("qrCode"), {
    text: shareLink,
    width: 128,
    height: 128,
    colorDark : "#000000",
    colorLight : "#ffffff"
  });

  // Update Social Links
  const msg = encodeURIComponent(`Join my screen share! Room ID: ${roomId}`);
  const url = encodeURIComponent(shareLink);
  
  document.getElementById("shareWhatsapp").href = `https://wa.me/?text=${msg} ${url}`;
  document.getElementById("shareFacebook").href = `https://www.facebook.com/sharer/sharer.php?u=${url}`;
  
  document.getElementById("shareNative").onclick = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join Stream',
          text: 'Join my screen share session!',
          url: shareLink
        });
      } catch (err) { console.log('Share failed', err); }
    } else {
      alert("Web Share API not supported on this browser.");
    }
  };
  // ---------------------------------------------
    
  // ICE candidates for Caller
  const callerCandidatesCollection = collection(roomRef, 'callerCandidates');
  
  pc.onicecandidate = async (event) => {
    if (event.candidate) {
      await addDoc(callerCandidatesCollection, event.candidate.toJSON());
    }
  };

  // Offer
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  await setDoc(roomRef, { offer });

  // Listen for answer
  onSnapshot(roomRef, async (snapshot) => {
    const data = snapshot.data();
    if (data?.answer && !pc.currentRemoteDescription) {
      await pc.setRemoteDescription(
        new RTCSessionDescription(data.answer)
      );
    }
  });

  // Listen for ICE from Callee
  onSnapshot(collection(roomRef, "calleeCandidates"), (snapshot) => {
    snapshot.docChanges().forEach(change => {
      if (change.type === "added") {
        const candidate = new RTCIceCandidate(change.doc.data());
        pc.addIceCandidate(candidate);
      }
    });
  });
};

/* ---------------- JOIN ROOM ---------------- */
document.getElementById("joinBtn").onclick = async () => {
  const roomId = document.getElementById("roomInput").value;
  roomRef = doc(db, "rooms", roomId);

  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) {
    alert("Room not found");
    return;
  }
  
  // ICE candidates for Callee
  const calleeCandidatesCollection = collection(roomRef, 'calleeCandidates');

  pc.onicecandidate = async (event) => {
    if (event.candidate) {
      await addDoc(calleeCandidatesCollection, event.candidate.toJSON());
    }
  };

  const offer = roomSnap.data().offer;
  await pc.setRemoteDescription(
    new RTCSessionDescription(offer)
  );

  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);

  await updateDoc(roomRef, { answer });

  // Listen for ICE from Caller
  onSnapshot(collection(roomRef, "callerCandidates"), (snapshot) => {
    snapshot.docChanges().forEach(change => {
      if (change.type === "added") {
         const candidate = new RTCIceCandidate(change.doc.data());
         pc.addIceCandidate(candidate);
      }
    });
  });
};

/* ---------------- INITIALIZATION & UI LOGIC ---------------- */
const urlParams = new URLSearchParams(window.location.search);
const roomParam = urlParams.get('room');

// Role Detection
if (roomParam) {
  document.body.classList.add('mode-joiner');
  document.getElementById('roomInput').value = roomParam;
  
  // Auto-connect listener (UI only)
  document.getElementById('joinBtn').addEventListener('click', () => {
    document.body.classList.add('viewing-active');
  });
} else {
  document.body.classList.add('mode-creator');
}

// Creator UI Triggers
document.getElementById('createBtn').addEventListener('click', () => {
  document.body.classList.add('sharing-active');
});

// Copy Buttons
document.getElementById('copyIdBtn').onclick = () => {
  const text = document.getElementById('roomId').innerText;
  navigator.clipboard.writeText(text);
  alert('Room ID copied!');
};

document.getElementById('copyLinkBtn').onclick = () => {
  const text = document.getElementById('shareLinkInput').value;
  navigator.clipboard.writeText(text);
  alert('Link copied!');
};

// Share Stream from Joiner View (Share Back)
document.getElementById('shareStreamBtn').onclick = () => {
  const shareLink = window.location.href;
  if(navigator.share) {
    navigator.share({ title: 'Join Stream', url: shareLink });
  } else {
    navigator.clipboard.writeText(shareLink);
    alert('Link copied!');
  }
};
