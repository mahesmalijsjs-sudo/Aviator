// =========================================================================
// FIREBASE CONFIGURATION (Connected to investpro-c1db5)
// =========================================================================
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyAmUDf9OcvvwQISGHAbUBVYJhqQOTdtCx8",
  authDomain: "investpro-c1db5.firebaseapp.com",
  databaseURL: "https://investpro-c1db5-default-rtdb.firebaseio.com",
  projectId: "investpro-c1db5",
  storageBucket: "investpro-c1db5.firebasestorage.app",
  messagingSenderId: "1044574061215",
  appId: "1:1044574061215:web:d7b35e67b6ffbd71d118aa",
  measurementId: "G-5PWMN6PNZV"
};

// Admin Login Credentials
const ADMIN_CREDENTIALS = {
  username: "admin",
  pin: "123456"
};

let db = null;
let isFirebaseConnected = false;

try {
  firebase.initializeApp(FIREBASE_CONFIG);
  db = firebase.database();
  isFirebaseConnected = true;
  console.log("Firebase Connected to investpro-c1db5!");
} catch (err) {
  console.error("Firebase Init Error:", err);
}
