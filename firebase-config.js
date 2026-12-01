// Datos de conexión de tu proyecto de Firebase.
export const firebaseConfig = {
  apiKey: "AIzaSyAQ2dXYOBMBLqHRNe0nec7g2-e5Xf9dYPU",
  authDomain: "mus-de-bolsillo.firebaseapp.com",
  databaseURL: "https://mus-de-bolsillo-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "mus-de-bolsillo",
  appId: "1:975863544155:web:cd106a071e3a16a581027e"
};
export const configured = !Object.values(firebaseConfig).some(v => String(v).startsWith("PEGA"));

