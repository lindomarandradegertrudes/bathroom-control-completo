// src/firebase.js
// ═══════════════════════════════════════════════════════════════════════
// Substitua os valores abaixo pelos do seu projeto Firebase
// Firebase Console → Configurações do projeto → Seus apps → </>
// ═══════════════════════════════════════════════════════════════════════
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyCjwrAMz-yEi4pt2IEiUCPu1iTiXsuK43s",
  authDomain: "monitoramento-de-saidas.firebaseapp.com",
  projectId: "monitoramento-de-saidas",
  storageBucket: "monitoramento-de-saidas.firebasestorage.app",
  messagingSenderId: "239138010623",
  appId: "1:239138010623:web:64510670533aeaa5a123ca",
  measurementId: "G-MN0S7CEQ1K"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export default app;
