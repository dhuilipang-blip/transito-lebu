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
export const PADRON_DEMO: CiudadanoPadron[] = [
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
