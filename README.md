# Lista de compras

Una lista de compras compartida para la casa. Se abre con un enlace desde el celular, sin instalar nada y sin crear cuentas.

![La lista en un celular](vista-previa.png)

## Qué hace

- Escribes lo que falta y le aparece a los demás en unos segundos.
- Separa los productos por tienda y recuerda dónde compras cada uno.
- Avisa si algo ya estaba en la lista.
- Un toque marca lo comprado, y se puede deshacer.
- Ofrece botones con lo que compras seguido.
- Acepta varios productos separados por comas y mensajes copiados de WhatsApp.
- Si no hay señal, guarda los cambios y los envía cuando vuelve.

## Úsala en tu casa

Necesitas una cuenta gratis de [Supabase](https://supabase.com), que guarda la lista, y una de GitHub, que muestra la página.

1. Haz un fork de este repositorio.
2. Crea un proyecto en Supabase. En **SQL Editor**, ejecuta [`base-de-datos/1-esquema.sql`](base-de-datos/1-esquema.sql).
3. Pon los nombres de tu casa en [`base-de-datos/2-crear-lista.sql`](base-de-datos/2-crear-lista.sql), ejecútalo y copia el resultado, que empieza por `#lista=`. No subas tus nombres al repositorio.
4. En [`docs/config.js`](docs/config.js), pon la URL y la llave **publishable** de tu proyecto. Ahí también puedes cambiar las tiendas.
5. En GitHub, ve a **Settings > Pages**, elige la rama `main` y la carpeta `/docs`.
6. Une la dirección de tu página con el resultado del paso 3 y comparte ese enlace con tu casa: `https://TU-USUARIO.github.io/lista-compras/#lista=...`

## Privacidad

El enlace completo es la llave de la lista: quien lo tenga puede verla y cambiarla. Compártelo solo con tu casa y no lo subas al repositorio. La base de datos guarda solo una huella (SHA-256) de la clave, y las tablas no se pueden leer directamente desde internet.

En el plan gratis, Supabase [pausa los proyectos con poca actividad durante 7 días](https://supabase.com/docs/guides/platform/free-project-pausing). Se reactivan desde su panel.

## Pruebas

```
npm install
npm test
```

Simulan dos teléfonos con una copia local de la base de datos. Usan el Chrome instalado; para usar otro, pon su ruta en la variable `CHROME`.

## Licencia

Código con licencia [MIT](LICENSE). La fuente Baloo 2 tiene su [propia licencia](docs/baloo-LICENCIA.txt).
