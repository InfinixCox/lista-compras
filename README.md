# Lista de compras

Una lista de compras compartida para la casa. Se abre con un enlace desde el celular, sin instalar nada y sin crear cuentas.

![La lista en un celular](vista-previa.png)

## Qué hace

- Escribes lo que falta y le aparece a los demás en unos segundos.
- Sugiere productos mientras escribes, con un catálogo de más de 300.
- Separa los productos por supermercado, farmacia y otras tiendas, permite ver una sola y recuerda dónde compras cada cosa.
- Se adapta al celular y al computador, y cada persona elige el color y el tamaño de la letra.
- Avisa si algo ya estaba en la lista.
- Un toque marca lo comprado, y se puede deshacer. Lo comprado se puede eliminar uno por uno o todo junto.
- Ofrece botones con lo que compras seguido.
- Acepta varios productos separados por comas y mensajes copiados de WhatsApp.
- Si no hay señal, guarda los cambios y los envía cuando vuelve.

## Úsala en tu casa

Necesitas una cuenta gratis de [Supabase](https://supabase.com), que guarda la lista, y una de GitHub, que muestra la página.

1. Haz un fork de este repositorio.
2. Crea un proyecto en Supabase. En **SQL Editor**, ejecuta en orden [`1-esquema.sql`](base-de-datos/1-esquema.sql), [`2-limites.sql`](base-de-datos/2-limites.sql), [`3-eliminar-comprados.sql`](base-de-datos/3-eliminar-comprados.sql) y [`4-tienda-elegida.sql`](base-de-datos/4-tienda-elegida.sql).
3. Pon los nombres de tu casa en [`5-crear-lista.sql`](base-de-datos/5-crear-lista.sql), ejecútalo y copia el resultado, que empieza por `#lista=`. No subas tus nombres al repositorio.
4. En [`docs/config.js`](docs/config.js), pon la URL y la llave **publishable** de tu proyecto. Pon la misma URL en la línea `Content-Security-Policy` de [`docs/index.html`](docs/index.html). Las tiendas se cambian en `config.js` y los productos en [`docs/catalogo.js`](docs/catalogo.js).
5. En GitHub, ve a **Settings > Pages**, elige la rama `main` y la carpeta `/docs`.
6. Une la dirección de tu página con el resultado del paso 3 y comparte ese enlace con tu casa: `https://TU-USUARIO.github.io/lista-compras/#lista=...`

## Seguridad

El enlace completo es la llave de la lista: quien lo tenga puede verla y cambiarla. Compártelo solo con tu casa y no lo subas al repositorio. Si llega a quien no debía, [`cambiar-enlace.sql`](base-de-datos/cambiar-enlace.sql) crea uno nuevo y el anterior deja de servir.

- La base de datos guarda solo una huella (SHA-256) de la clave.
- Las tablas no se pueden leer desde internet. Solo hay seis funciones, y todas exigen la clave.
- Hay un máximo de 120 cambios por minuto y 300 productos pendientes por lista.
- La página solo ejecuta su propio código y solo se conecta a tu Supabase (Content Security Policy).
- Lo que se escribe se muestra siempre como texto, nunca como código.
- La clave se quita de la barra de direcciones al abrir la página, y queda guardada en ese navegador.

No hay cuentas ni contraseñas, así que no la uses para guardar datos delicados.

En el plan gratis, Supabase [pausa los proyectos con poca actividad durante 7 días](https://supabase.com/docs/guides/platform/free-project-pausing). Se reactivan desde su panel.

## Cómo sabe en qué tienda va cada cosa

Busca en el [catálogo](docs/catalogo.js), en un [diccionario](docs/diccionario.js) de productos y marcas, y en un [listado de medicamentos](docs/medicamentos.js) tomado de los datos abiertos del INVIMA. Tolera errores de escritura. Si no conoce algo, lo avisa, y si alguien cambia la tienda a mano, esa elección gana desde entonces.

## Pruebas

```
npm install
npm test
```

Revisan que casi 300 productos queden en su tienda y simulan dos teléfonos con una copia local de la base de datos. Usan el Chrome instalado; para usar otro, pon su ruta en la variable `CHROME`.

## Licencia

Código con licencia [MIT](LICENSE). La fuente Baloo 2 tiene su [propia licencia](docs/baloo-LICENCIA.txt). `docs/medicamentos.js` se adaptó de [Código Único de Medicamentos Vigentes](https://www.datos.gov.co/d/i7cb-raxc), del INVIMA, y tiene licencia [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es).
