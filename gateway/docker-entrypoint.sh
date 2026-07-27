#!/bin/sh
# Arranque del contenedor.
#
# 1. Aplica el esquema a la base de datos.
# 2. Si eso va bien, levanta el servidor.
#
# El `set -e` es importante: si la base no está lista o el cambio de esquema
# necesita confirmación manual (porque borraría datos), el contenedor MUERE en
# vez de arrancar contra un esquema viejo. Un despliegue fallido y visible es
# mucho mejor que uno "a medias" que empieza a dar errores raros en caliente.
set -e

echo "[gateway] aplicando esquema a la base de datos…"
npx prisma db push --skip-generate

echo "[gateway] arrancando en el puerto ${PORT:-3000}"
exec npm run start -- -p "${PORT:-3000}"
