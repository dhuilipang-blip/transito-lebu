export type CiudadanoPadron = {
  rut: string; // normalized 12345678-9
  nombreCompleto: string;
  telefono: string;
  correo: string;
  sector: string;
  claseAnterior?: string;
};

// Padrón de demostración local (RUTs chilenos válidos, Módulo 11).
// En producción este origen se reemplaza/ complementa por convenio oficial.
//
// DEMO EN VIVO (expositores):
// - Agregue aquí el/los RUT reales de quienes presentarán, con formato "12345678-9".
// - Use un RUT válido (Módulo 11) para que el autocompletado se dispare.
// - Si el RUT real NO se agrega aquí, igual será detectado por el QR; si no existe en
//   Supabase/reservas previas, el sistema limpiará datos de ejemplo y pedirá completar contacto.
// Ejemplo:
// {
//   rut: "12.345.678-9",
//   nombreCompleto: "Nombre Apellido Expositor",
//   telefono: "+56 9 1234 5678",
//   correo: "nombre@correo.cl",
//   sector: "Lebu Centro",
//   claseAnterior: "Clase B",
// },
export const PADRON_DEMO: CiudadanoPadron[] = [
  // REGISTRO DE PRUEBA PARA DEMO EN VIVO (reemplazar por RUT real del expositor)
  // IMPORTANTE: usar RUT válido (Módulo 11). Este placeholder es válido pero ficticio.
  {
    rut: "10111222-5", // REEMPLAZAR por RUT real válido del expositor antes de la presentación (formato normalizado interno)
    nombreCompleto: "Nombre Expositor Demo (reemplazar)",
    telefono: "+56 9 0000 0000",
    correo: "expositor.demo@munilebu.cl",
    sector: "Lebu Centro",
    claseAnterior: "Clase B",
  },
  {
    rut: "12345678-5",
    nombreCompleto: "Juan Andrés Pérez González",
    telefono: "+56 9 8765 4321",
    correo: "juan.perez@gmail.com",
    sector: "Lebu Centro",
    claseAnterior: "Clase B",
  },
  {
    rut: "15345678-K",
    nombreCompleto: "María Fernanda Riquelme Soto",
    telefono: "+56 9 5432 1876",
    correo: "maria.riquelme@outlook.cl",
    sector: "Santa Rosa",
    claseAnterior: "Clase B",
  },
  {
    rut: "9876543-3",
    nombreCompleto: "Carlos Alberto Muñoz Herrera",
    telefono: "+56 9 7654 3210",
    correo: "carlos.munoz@hotmail.com",
    sector: "Pehuén",
    claseAnterior: "Clase C",
  },
  {
    rut: "7654321-6",
    nombreCompleto: "Ana Luisa Contreras Vidal",
    telefono: "+56 9 9123 4567",
    correo: "ana.contreras@gmail.com",
    sector: "Bocalebu",
    claseAnterior: "Clase B",
  },
  {
    rut: "15234567-4",
    nombreCompleto: "Diego Ignacio Fuentes Jara",
    telefono: "+56 9 8345 6789",
    correo: "diego.fuentes@live.cl",
    sector: "La Aguada",
  },
];

export function buscarEnPadron(rutDb: string): CiudadanoPadron | null {
  return PADRON_DEMO.find((p) => p.rut === rutDb) ?? null;
}
