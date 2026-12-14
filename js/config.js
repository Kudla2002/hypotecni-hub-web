/* Konfigurace nasazení. Webová konfigurace Firebase NENÍ tajná (data chrání firestore.rules).
   Dokud je FIREBASE null, appka běží jen v demo režimu (data v prohlížeči). Postup: docs/NASAZENI.md */
export const FIREBASE = { apiKey: "AIzaSyDy6H-8XrH4qDeOR4QiyoMp9dCFihApeFQ", authDomain: "hypotecni-hub.firebaseapp.com", projectId: "hypotecni-hub", appId: "1:1024706602715:web:678c053bbe9d2f264f8efe" };
/* příklad:
export const FIREBASE = { apiKey: "…", authDomain: "hypotecni-hub.firebaseapp.com", projectId: "hypotecni-hub", appId: "…" };
*/
export const ORG = "hub";            /* ostrá data: /orgs/hub · serverové demo: /orgs/demo */
export const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/12.6.0/";
