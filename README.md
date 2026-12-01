# Mus de Bolsillo (versión online)

Juego de mus para móvil. Se juega solo contra la IA, en pareja con un amigo, o en partidas online
con emparejamiento automático (tu pareja contra otra pareja, o con jugadores sueltos). No hace falta
cuenta para jugar: se entra con un nombre.

Es una web estática (HTML + JS). El tiempo real lo pone Firebase Realtime Database (plan gratuito).

## Qué necesitas
- Una cuenta de Google (para Firebase).
- Una cuenta gratuita en Netlify, Cloudflare Pages o GitHub (para publicar la web).

## Paso 1. Crear el proyecto en Firebase
1. Entra en https://console.firebase.google.com y pulsa **Crear un proyecto**. Ponle un nombre (por ejemplo `mus-de-bolsillo`). Puedes desactivar Google Analytics.
2. Menú **Compilación → Authentication → Comenzar → Método de acceso** y activa **Anónimo**.
3. Menú **Compilación → Realtime Database → Crear base de datos**. Elige una ubicación en Europa (Bélgica `europe-west1`). Empieza en **modo bloqueado**.
4. En Realtime Database, pestaña **Reglas**: borra lo que hay, pega el contenido de `database.rules.json` y pulsa **Publicar**.

## Paso 2. Conectar la web con tu Firebase
1. En Firebase: engranaje **Configuración del proyecto → General → Tus apps → icono web `</>`**. Regístrala (no hace falta Hosting).
2. Te muestra un bloque `firebaseConfig`. Copia sus valores en el archivo `firebase-config.js`:
   `apiKey`, `authDomain`, `databaseURL`, `projectId`, `appId`.
   Si no aparece `databaseURL`, está arriba en la pantalla de Realtime Database (empieza por `https://` y acaba en `firebasedatabase.app`).
   La clave de la API no es secreta: la seguridad la dan las reglas del paso anterior.

## Paso 3. Publicar la web
Elige una:
- **Netlify** (lo más fácil): entra en https://app.netlify.com/drop y arrastra la carpeta entera del proyecto. Te da una dirección pública.
- **Cloudflare Pages**: Workers y Pages → Crear → Pages → **Subir activos**, y sube la carpeta.
- **GitHub Pages**: sube los archivos a un repositorio y activa Pages en Settings.

## Paso 4. Autorizar el dominio
En Firebase: **Authentication → Configuración → Dominios autorizados → Añadir dominio** y pon la dirección de tu web (sin `https://`).

## Probar
Abre la web en dos móviles. En uno pulsa **Jugar en pareja**, en el otro escribe el código en **Unirme**.
Para el emparejamiento, dos parejas pulsan **Buscar rivales**, o dos personas sueltas pulsan **Partida rápida**.

En iPhone: Safari → Compartir → **Añadir a pantalla de inicio**.

## Tiempo y señas
- En las partidas online cada decisión tiene 15 segundos (25 para descartar). Si se acaba el tiempo, se elige lo más prudente: paso, no quiero, mus, o no descartar. Se puede cambiar en `app.js` (`T_DECIDE`, `T_DISCARD`, `T_NEXT`).
- Si tu compañero es una persona, aparece el botón **Señas** bajo tu mano. Le mandas un mensaje rápido («Tengo 3 reyes», «Quiero mus», «Frena»…) que solo ve él. Con un 12 % de probabilidad (`CATCH` en `app.js`) un rival la pilla y la ve marcada como «Seña pillada», como en la vida real.

## Cómo funciona
- Una persona de cada sala (el anfitrión) ejecuta la partida. Los demás reciben solo lo que deben ver: su mano y la mesa.
- Los asientos vacíos los juega la IA. Si alguien se va, la IA ocupa su sitio. El anfitrión también puede pasar a alguien a IA desde el menú ≡.
- Emparejamiento: las salas que buscan se anotan en `open/`. Una sala se une a otra de código menor, así dos salas nunca se esperan entre sí.
- Una sala completa (4 personas) empieza sola. Con 2 o 3 personas empieza sola a los 30 segundos de buscar.

## Límites conocidos
- Si el anfitrión cierra la app, la partida termina para todos.
- Plan gratuito de Firebase (Spark): hasta 100 conexiones simultáneas y 10 GB de descarga al mes. De sobra para empezar, y no puede generar cargos.
- Las salas se borran solas cuando el anfitrión sale. Si alguna se queda colgada, bórrala desde la consola de Firebase.
- Esta versión se probó con una base de datos simulada, no con tu Firebase real. Si algo falla, abre la consola del navegador (en Safari de Mac: Desarrollo → Mostrar consola) y mira el error.

## Cantidad de la apuesta
Al envidar eliges cuántas piedras (2 a 30) y al subir eliges a cuánto (hasta 40), con los botones −5, −, +, +5. "Atrás" vuelve a las opciones. Si se acaba el tiempo, vuelve atrás y se aplica la respuesta por defecto.


## 8 reyes o 4 reyes
En la pantalla de inicio se elige la modalidad (se recuerda en el móvil):
- **8 reyes**: los 3 cuentan como reyes y los 2 como ases.
- **4 reyes**: cada carta es lo que es.

La partida rápida y la búsqueda de rivales solo juntan salas con la misma modalidad. Las salas por código
juegan siempre con la modalidad de quien las creó; quien entra con el código la ve en la sala.
No hace falta cambiar las reglas de Firebase.
