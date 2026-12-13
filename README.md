# Arreglalo Ya

Aplicación web para conectar clientes con trabajadores de servicios. El proyecto está dividido en un backend NestJS y un frontend Angular.

## Requisitos

- Node.js y npm, en versiones compatibles con las dependencias de los archivos \`Backend/package.json\` y \`frontend/package.json\`.
- PostgreSQL.
- pgAdmin 4 (para crear y administrar la base de datos).

No es necesario instalar Angular CLI ni NestJS globalmente: \`npm install\` instala las dependencias locales declaradas por cada parte del proyecto.

## Crear la base de datos en pgAdmin

El script SQL crea las tablas y carga datos base/de demostración, pero **no crea la base de datos**. Primero crea una base vacía:

1. Inicia PostgreSQL y abre pgAdmin.
2. En el panel izquierdo, haz clic derecho en **Databases** y elige **Create → Database…**.
3. Pon como nombre \`ArreglaloYa\` (o usa otro nombre y luego actualízalo en \`Backend/.env\`).
4. Guarda la base. Haz clic derecho sobre ella y abre **Query Tool**.
5. Abre \`BaseDeDatos/ArreglaloYa_BD_Completa.sql\` en Query Tool.
6. Ejecuta **todo el archivo desde el inicio** con F5.

El usuario de PostgreSQL que ejecuta el script debe poder crear las extensiones que solicita el SQL. No ejecutes el archivo sobre una base con tablas del proyecto ni solo desde una línea intermedia. Si el script se ejecutó parcialmente y falló, crea otra base vacía y ejecútalo completo allí.

## Configurar y ejecutar el backend

1. Copia \`Backend/.env.example\` como \`Backend/.env\`.
2. Edita \`Backend/.env\` con la conexión local a PostgreSQL. Por ejemplo:

   \`\`\`env
   DB_HOST=localhost
   DB_PORT=5432
   DB_USERNAME=postgres
   DB_PASSWORD=TU_CONTRASENA_DE_POSTGRES
   DB_DATABASE=ArreglaloYaV2
   JWT_SECRET=CAMBIA_ESTO_POR_UN_SECRETO_LARGO
   JWT_EXPIRES_IN=8h
   CLAVE_CIFRADO=CLAVE_HEXADECIMAL_PROPIA_DE_64_CARACTERES
   \`\`\`

   \`DB_DATABASE\` debe coincidir exactamente con el nombre que creaste en pgAdmin. No subas el archivo \`.env\` con contraseñas o secretos al repositorio.

3. En una terminal, instala e inicia el backend:

   \`\`\`powershell
   cd Backend
   npm install
   npm run start:dev
   \`\`\`

   El backend queda disponible en \`http://localhost:3000\`.

## Instalar y ejecutar el frontend

Abre otra terminal:

\`\`\`powershell
cd frontend
npm install
npm start
\`\`\`

El frontend queda disponible en \`http://localhost:4200\` y se conecta al backend en \`http://localhost:3000\`.

## Cuentas de demostración

Si ejecutaste el script de base de datos que contiene las cuentas demo, todas usan esta contraseña:

\`\`\`
Demo2026!
\`\`\`

| Rol | Correo |
|---|---|
| Cliente | \`demo.cliente@arreglalo.test\` |
| Trabajador | \`demo.trabajador@arreglalo.test\` |
| Inspector | \`demo.inspector@arreglalo.test\` |
| Supervisor | \`demo.supervisor@arreglalo.test\` |
| Super supervisor | \`demo.supervisor2@arreglalo.test\` |

Son cuentas de prueba. No uses esos datos en un entorno público.

## Solución rápida de problemas

- **El backend no conecta a PostgreSQL:** verifica que el servicio de PostgreSQL esté iniciado y que \`DB_HOST\`, \`DB_PORT\`, \`DB_USERNAME\`, \`DB_PASSWORD\` y \`DB_DATABASE\` en \`Backend/.env\` correspondan a la conexión real.
- **Cambiaste el \`.env\`:** detén el backend y vuelve a iniciarlo para que lea la configuración nueva.
- **El SQL informa que una tabla ya existe o no encuentra una relación:** probablemente se ejecutó sobre una base usada o solo se ejecutó una parte. Crea una base vacía y vuelve a ejecutar el archivo completo desde el inicio.
- **La página no conecta al backend:** comprueba que ambos servidores estén ejecutándose en los puertos 4200 y 3000.
