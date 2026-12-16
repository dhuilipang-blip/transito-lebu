export const SECTORES = [
  "Centro",
  "Pehuén",
  "Santa Rosa",
  "Bocalebu",
  "Villa Los Héroes",
  "Millongue",
  "Sector Rural",
] as const;

export type Sector = (typeof SECTORES)[number];

export const TRAMITES = [
  "Primera Licencia",
  "Renovación",
  "Duplicado",
  "Extensión de Clase",
] as const;

export type Tramite = (typeof TRAMITES)[number];

export const CLASES = [
  { value: "B", label: "Clase B (automóviles)" },
  { value: "C", label: "Clase C (motocicletas)" },
  { value: "A1", label: "Clase Profesional A1 (taxis)" },
  { value: "A2", label: "Clase Profesional A2 (ambulancias, transporte 5-17 pax)" },
  { value: "A3", label: "Clase Profesional A3 (transporte escolar, ambulancias)" },
  { value: "A4", label: "Clase Profesional A4 (buses y carga simple)" },
  { value: "A5", label: "Clase Profesional A5 (carga >3.500 kg, articulados)" },
  { value: "D", label: "Clase D (maquinaria automotriz)" },
] as const;

export type ClaseLicencia = (typeof CLASES)[number]["value"];

export function tramiteRequierePrueba(tramite: Tramite): boolean {
  return tramite === "Primera Licencia" || tramite === "Extensión de Clase";
}

export function examenesParaTramite(tramite: Tramite): string[] {
  if (tramite === "Primera Licencia") {
    return [
      "Examen médico psicotécnico (visión, audiometría, reactimetría)",
      "Examen teórico (normas de tránsito y seguridad vial)",
      "Examen práctico de conducción en circuito municipal",
    ];
  }
  if (tramite === "Extensión de Clase") {
    return [
      "Examen médico psicotécnico (visión, audiometría, reactimetría)",
      "Examen teórico específico de la clase solicitada",
      "Examen práctico de conducción en la clase solicitada",
    ];
  }
  if (tramite === "Renovación") {
    return [
      "Examen médico psicotécnico (visión, audiometría, reactimetría)",
      "Sin examen teórico ni práctico (salvo casos indicados por el médico o la ley)",
    ];
  }
  // Duplicado
  return [
    "Examen médico psicotécnico (visión, audiometría, reactimetría)",
    "Sin examen teórico ni práctico",
  ];
}

export type DocItem = { id: string; label: string; hint?: string };

export function documentosParaTramite(tramite: Tramite): DocItem[] {
  const base: DocItem[] = [
    { id: "cedula", label: "Cédula de identidad vigente", hint: "Original y en buen estado" },
    { id: "residencia", label: "Certificado de residencia en la comuna de Lebu", hint: "Emitido por Junta de Vecinos u organismo competente" },
    { id: "multas", label: "Certificado de multas de tránsito (Ley 18.287)", hint: "Puede obtenerlo en Registro Civil o en línea" },
  ];

  if (tramite === "Primera Licencia") {
    return [
      ...base,
      { id: "basica", label: "Certificado de estudios (mínimo 8° básico)", hint: "Obligatorio para primera licencia" },
      { id: "curso", label: "Certificado de curso de conducción profesional", hint: "Solo si solicita clase profesional A1-A5" },
    ];
  }
  if (tramite === "Renovación") {
    return [
      ...base,
      { id: "licencia_anterior", label: "Licencia de conducir anterior (o denuncia por extravío)", hint: "Para verificación de vigencia y clase" },
    ];
  }
  if (tramite === "Duplicado") {
    return [
      ...base,
      { id: "denuncia", label: "Constancia de Carabineros por extravío/robo (si aplica)", hint: "Obligatoria en caso de robo o extravío" },
      { id: "bloqueo", label: "Declaración jurada simple de bloqueo de licencia", hint: "Formato disponible en la Dirección de Tránsito" },
    ];
  }
  // Extensión de Clase
  return [
    ...base,
    { id: "licencia_vigente", label: "Licencia de conducir vigente (clase actual)", hint: "Debe estar habilitada y no suspendida" },
    { id: "curso", label: "Certificado de curso de conducción para la nueva clase", hint: "Requerido para clases profesionales" },
  ];
}

export const JORNADAS = {
  manana: {
    key: "manana" as const,
    label: "Mañana",
    horario: "08:30 - 13:00 hrs",
    inicio: "08:30",
    fin: "13:00",
    cupos: 12,
  },
  tarde: {
    key: "tarde" as const,
    label: "Tarde",
    horario: "14:30 - 17:00 hrs",
    inicio: "14:30",
    fin: "17:00",
    cupos: 10,
  },
};

export type JornadaKey = keyof typeof JORNADAS;

export function slotsParaJornada(jornada: JornadaKey): string[] {
  // Genera bloques de 20 minutos dentro de la jornada.
  if (jornada === "manana") {
    return [
      "08:30", "08:50", "09:10", "09:30", "09:50",
      "10:10", "10:30", "10:50", "11:10", "11:30",
      "11:50", "12:10",
    ];
  }
  return [
    "14:30", "14:50", "15:10", "15:30", "15:50",
    "16:10", "16:30", "16:50", "17:10", "17:30",
  ];
}

export const DOCTORES = [
  {
    id: "gabinete-1",
    nombre: "Gabinete Psicotécnico Municipal",
    detalle: "Evaluación psicométrica y reactimetría",
    box: "Box 1 - Gabinete Psicotécnico",
  },
  {
    id: "medico-1",
    nombre: "Box Médico Municipal - Médico General",
    detalle: "Evaluación de visión y audiometría",
    box: "Box 2 - Médico General",
  },
  {
    id: "medico-2",
    nombre: "Box Médico Municipal - Evaluación Integral",
    detalle: "Control médico general + psicotécnico",
    box: "Box 3 - Evaluación Integral",
  },
] as const;

export const VALORES_TRAMITE: Record<Tramite, number> = {
  "Primera Licencia": 42500,
  "Renovación": 34800,
  "Extensión de Clase": 38900,
  "Duplicado": 22400,
};

export function formatCLP(value: number): string {
  return value.toLocaleString("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });
}

export type MetodoPago = "transferencia" | "webpay" | "caja";

export const METODOS_PAGO: { id: MetodoPago; label: string; description: string }[] = [
  {
    id: "transferencia",
    label: "Transferencia Electrónica Directa",
    description: "Paga desde tu banco (preparado para integración Khipu / Fintoc).",
  },
  {
    id: "webpay",
    label: "Tarjeta de Débito / Crédito (Webpay Plus)",
    description: "Redcompra, Visa, Mastercard y más a través de Transbank Webpay Plus.",
  },
  {
    id: "caja",
    label: "Pago Presencial en Caja Municipal",
    description: "Reserva tu hora y paga en la caja de la Municipalidad de Lebu.",
  },
];

export type BancoChile = {
  id: string;
  nombre: string;
  corto: string;
  tipo: string;
  color: string;
};

export const BANCOS_CHILE: BancoChile[] = [
  { id: "bancoestado", nombre: "BancoEstado", corto: "BancoEstado", tipo: "CuentaRUT / Cuenta Vista", color: "#f26b21" },
  { id: "bchile", nombre: "Banco de Chile", corto: "Banco de Chile", tipo: "Cuenta Corriente / Vista", color: "#003a70" },
  { id: "santander", nombre: "Banco Santander", corto: "Santander", tipo: "Cuenta Corriente / Vista", color: "#ec0000" },
  { id: "bci", nombre: "BCI", corto: "BCI", tipo: "Cuenta Corriente / Vista / Mach", color: "#2e5aa7" },
  { id: "itau", nombre: "Itaú", corto: "Itaú", tipo: "Cuenta Corriente / Vista", color: "#ff6200" },
  { id: "scotiabank", nombre: "Scotiabank", corto: "Scotiabank", tipo: "Cuenta Corriente / Vista", color: "#ec111a" },
  { id: "falabella", nombre: "Banco Falabella", corto: "Falabella", tipo: "Cuenta Corriente / CMR", color: "#3d8b37" },
  { id: "security", nombre: "Banco Security", corto: "Security", tipo: "Cuenta Corriente / Vista", color: "#5a2d82" },
  { id: "bice", nombre: "Banco BICE", corto: "BICE", tipo: "Cuenta Corriente / Vista", color: "#00529b" },
  { id: "consorcio", nombre: "Banco Consorcio", corto: "Consorcio", tipo: "Cuenta Corriente / Vista", color: "#003057" },
  { id: "coopeuch", nombre: "Coopeuch", corto: "Coopeuch", tipo: "Cuenta Vista / CuentaRUT Coop", color: "#e2001a" },
];
