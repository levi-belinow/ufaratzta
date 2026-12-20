/* Firebase settings for the website version.
   Firebase web settings are meant to be public: the database rules (firestore.rules) protect the data.

   ONE STEP LEFT: replace PASTE_API_KEY_HERE below with the project's Web API key
   (Firebase console → Project settings → General → Your apps → Ufaratzta web → apiKey, it starts with "AIza").
   Keep the quotation marks around it. */
var FIREBASE_API_KEY = "PASTE_API_KEY_HERE";

window.FIREBASE_CONFIG = /PASTE_API_KEY/.test(FIREBASE_API_KEY) ? null : {
  apiKey: FIREBASE_API_KEY,
  authDomain: "ufaratzta-41190.firebaseapp.com",
  projectId: "ufaratzta-41190",
  appId: "1:409246063699:web:93077124b91eba70483aa6"
};
