# Agenda de Irati y Julen

Agenda con pictogramas para niños que aún no saben leer (tablet de la cocina, en horizontal).
Dos columnas, primero Irati y después Julen, con lo que tienen hoy en sus calendarios de Google, de arriba abajo y sin horas.
Lo que ya ha pasado se tacha con un tic verde; lo que toca ahora o después brilla. Si un día no tienen nada, sale un dibujo de jugar.

- **Semana:** arriba, hoy y los seis días siguientes, cada uno con su color. Al tocar un día se ve; a los 45 segundos vuelve solo a hoy.
- **Días de cole:** hay cole de lunes a viernes, salvo los días con una cita «No hay cole» en el calendario de la familia. Sale el dibujo del
  cole por la mañana (se tacha a las 14 h) o el de jugar, y en la tira de la semana cada día lleva un cole o una casa.
- **Partes del día:** mochila (lo que hay que llevar), mañana, tarde y noche, con su dibujo y su fondo.
- **Voz:** al tocar un dibujo se ve en grande y dice qué es. Con el botón verde se marca como hecho (solo se guarda en la tablet y solo hoy).
- **Medicinas y gotas:** no se tachan solas; se quedan con un aviso naranja hasta que alguien las marca. No es un registro médico.
- **Abajo:** desde las 16 h, lo que hay que llevar mañana; y cuántas noches (lunas) faltan para algo especial, hasta 10.
- **Sin conexión** se sigue viendo la semana que llegó la última vez.

## Cómo escribir las citas
- «Llevar compost al cole» sale en la mochila. «Visita de Papá Noel — llevar jersey» da los dos dibujos.
- «PISCINA (MARIA)» enseña el nombre de la persona.
- Para elegir el dibujo a mano, escribir `#nombre` en el título o la descripción de la cita, por ejemplo `#cine`, `#parque` o `#abuelos`.
  Los nombres válidos son los de `REGLAS` y `REGLAS_LLEVAR` en `apps-script/Code.gs`.

## Cómo funciona
- `apps-script/Code.gs`: Apps Script del propietario. Solo responde a un POST con la clave, solo lee los calendarios de Irati y Julen (y del de la familia, solo los «No hay cole»)
  (hoy y los próximos días) y **nunca envía títulos, horas, lugares, dosis ni descripciones**: solo un identificador opaco, el nombre del
  pictograma, la parte del día, si ya ha pasado y el nombre de la profe si va entre paréntesis.
  Una cita que no encaja con ninguna regla sale como estrella y queda apuntada en el registro del script.
- La web (`index.html`, `app.js`, `estilos.css`) pinta los pictogramas creando elementos (sin `innerHTML` con datos de fuera)
  y solo acepta pictogramas de su lista. Política de seguridad de contenido estricta: solo habla con `script.google.com`.
- La clave llega una vez con el enlace `#clave=…` (lo genera `generarClave()` y solo lo ve el propietario) y se guarda en la tablet.
  No hay ninguna clave en este repositorio, ni los identificadores de los calendarios: van en las propiedades del script
  (`CLAVE`, `CAL_IRATI`, `CAL_JULEN`, `CAL_FAMILIA`).
- Cuando hay una versión nueva, la app abierta se recarga sola en menos de una hora.

## Pictogramas
Los pictogramas utilizados son propiedad del Gobierno de Aragón y han sido creados por Sergio Palao para ARASAAC (https://arasaac.org),
que los distribuye bajo licencia Creative Commons BY-NC-SA. Uso familiar sin ánimo de lucro.
La fuente Fredoka se distribuye con licencia SIL Open Font License (`fuentes/OFL-Fredoka.txt`).

Al cambiar algo: subir `?v=N` en `index.html` y `VERSION` en `sw.js`.
