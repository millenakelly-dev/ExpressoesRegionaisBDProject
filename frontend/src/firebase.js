import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// Sem as variáveis, o mapa continua abrindo, só que sem login
export const auth = Object.values(config).every(Boolean) ? getAuth(initializeApp(config)) : null;
if (auth) auth.languageCode = "pt-BR"; // e-mails do Firebase em português
