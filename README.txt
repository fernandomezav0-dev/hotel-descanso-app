HOTEL EL DESCANSO ETERNO (APF2 - UTP)
React 19 vs Angular 22 - Paquete Portable Completo
====================================================

1. COMO EJECUTAR EN LOCAL (CUALQUIER PC WINDOWS CON NODE.JS)
   - Haz doble clic en:  iniciar.bat
   - Automaticamente encendera:
       * MySQL 8.4 portable (puerto 3306, dentro de runtime\mysql)
       * Backend React      (puerto 3001 -> BD: hotel_descanso_react)
       * Backend Angular    (puerto 3002 -> BD: hotel_descanso_angular)
       * Frontend React 19  (http://127.0.0.1:4173)
       * Frontend Angular 22(http://127.0.0.1:4200)
   - Abrira automaticamente ambas paginas en tu navegador predeterminado.
   - Credenciales de recepcion:  admin  /  admin123
   - Cuando termines, cierra todo limpiamente con:  detener.bat

2. COMO VER LAS BASES DE DATOS EN MYSQL WORKBENCH
   - Primero ejecuta iniciar.bat (para encender el puerto 3306).
   - En MySQL Workbench crea una conexion con:
       * Host Name / IP: 127.0.0.1
       * Port:           3306
       * User Name:      root
       * Password:       (vacio)
   - Veras dos esquemas independientes:
       * hotel_descanso_react
       * hotel_descanso_angular

3. COMO SUBIR A NETLIFY (SIN API NI CREDENCIALES)
   - Abre la carpeta:  Para-Netlify\
       * Para-Netlify\react-netlify\dist    -> arrastrar directo a Netlify Drop (o subir toda la carpeta a GitHub)
       * Para-Netlify\angular-netlify\dist  -> arrastrar directo a Netlify Drop (o subir toda la carpeta a GitHub)
   - Ambas versiones estan 100% limpias: no contienen server/, .env, claves ni llamadas a localhost.
     Funcionan de forma independiente usando localStorage del navegador e incluyen _redirects para rutas SPA.
