// Datos de tu proyecto de Supabase (Project Settings > API Keys).
// La llave "publishable" se puede publicar: sin la clave secreta del enlace no muestra ninguna lista.
// Nunca pongas aquí la llave "secret" ni la "service_role".
// Si cambias la url, cámbiala también en la línea Content-Security-Policy de index.html.
const CONFIG = {
  url: "https://bgtunehrjijtntcccfdz.supabase.co",
  llavePublica: "sb_publishable_59zllvcsIEeNE4pMX9Xz-g_8lHMaRXr",
  // La primera tienda recibe lo que no se reconozca.
  tiendas: [
    { nombre: "Supermercado", color: "#FFD95A" },
    { nombre: "Farmacia", color: "#A9D2FF" },
    { nombre: "Dollarcity", color: "#9BE3C3" },
    { nombre: "Mascotas", color: "#FFC09E" },
    { nombre: "Otros", color: "#DCCFFB" }
  ]
};
