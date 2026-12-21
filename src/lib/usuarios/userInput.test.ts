import { describe, expect, it } from "vitest";
import { estimateEndDate, formatCedula, normalizeCedula, validateUsuarioInput } from "./userInput";

describe("normalizeCedula", () => {
  it("quita puntos, espacios y guiones", () => {
    expect(normalizeCedula("1.019.442.881")).toEqual({ ok: true, value: "1019442881" });
    expect(normalizeCedula(" 1019 442-881 ")).toEqual({ ok: true, value: "1019442881" });
  });

  it("explica por qué no sirve una cédula", () => {
    expect(normalizeCedula("")).toEqual({ ok: false, error: "Cédula vacía" });
    expect(normalizeCedula("1.0A4.221")).toEqual({ ok: false, error: "La cédula tiene letras" });
    expect(normalizeCedula("123")).toEqual({ ok: false, error: "La cédula es muy corta" });
  });
});

describe("formatCedula", () => {
  it("agrupa de a tres con puntos, como se escribe en Colombia", () => {
    expect(formatCedula("1019442881")).toBe("1.019.442.881");
    expect(formatCedula("52123456")).toBe("52.123.456");
  });
});

const valid = {
  nombre: "Tomás Esteban Rincón Duarte",
  cedula: "1.030.771.564",
  email: "tomas.rincon@unal.edu.co",
  tipo: "practicante",
  institucionId: "3",
  sedeId: "12",
  horasRequeridas: "240",
  fechaInicio: "2026-08-01",
  horaInicio: "08:00",
  horaFin: "12:00",
  activo: "true",
};

describe("validateUsuarioInput", () => {
  it("normaliza un usuario válido", () => {
    expect(validateUsuarioInput(valid)).toEqual({
      ok: true,
      value: {
        tipo: "practicante",
        nombre: "Tomás Esteban Rincón Duarte",
        cedula: "1030771564",
        email: "tomas.rincon@unal.edu.co",
        institucionId: 3,
        sedeId: 12,
        horasRequeridas: 240,
        fechaInicio: new Date(2026, 7, 1),
        horaInicio: "08:00",
        horaFin: "12:00",
        activo: true,
        minutosPrevios: 0,
      },
    });
  });

  it("el correo y el horario son opcionales", () => {
    const result = validateUsuarioInput({ ...valid, email: " ", horaInicio: "", horaFin: "" });
    expect(result.ok && result.value).toMatchObject({ email: null, horaInicio: null, horaFin: null });
  });

  it("junta espacios repetidos en los textos", () => {
    const result = validateUsuarioInput({ ...valid, nombre: "  Tomás   Rincón " });
    expect(result.ok && result.value.nombre).toBe("Tomás Rincón");
  });

  it("marca cada campo obligatorio vacío", () => {
    const result = validateUsuarioInput({});
    expect(result.ok).toBe(false);
    expect(!result.ok && Object.keys(result.errors).sort()).toEqual(
      ["cedula", "sedeId", "fechaInicio", "horasRequeridas", "nombre", "tipo", "institucionId"].sort()
    );
  });

  it("puede no exigir fecha de inicio (importación desde Excel)", () => {
    const result = validateUsuarioInput({ ...valid, fechaInicio: "" }, { requireFechaInicio: false });
    expect(result.ok && result.value.fechaInicio).toBeNull();
  });

  it("explica errores de formato en español llano", () => {
    const result = validateUsuarioInput({
      ...valid,
      email: "tomas@",
      horasRequeridas: "doscientas",
      horaInicio: "8am",
    });
    expect(!result.ok && result.errors).toEqual({
      email: "El correo no parece válido",
      horasRequeridas: "Horas exigidas sin número",
      horaInicio: "Escribe la hora como 08:00",
    });
  });

  it("exige inicio y fin juntos, y fin después de inicio", () => {
    const soloInicio = validateUsuarioInput({ ...valid, horaFin: "" });
    expect(!soloInicio.ok && soloInicio.errors.horaFin).toBe("Falta la hora de fin del horario");

    const alReves = validateUsuarioInput({ ...valid, horaInicio: "12:00", horaFin: "08:00" });
    expect(!alReves.ok && alReves.errors.horaFin).toBe("La hora de fin debe ser después del inicio");
  });

  it("rechaza fechas que no existen", () => {
    const result = validateUsuarioInput({ ...valid, fechaInicio: "2026-02-30" });
    expect(!result.ok && result.errors.fechaInicio).toBe("La fecha de inicio no es válida");
  });

  it("explica la institución o sede que falta o no es un ID", () => {
    const result = validateUsuarioInput({ ...valid, institucionId: "", sedeId: "abc" });
    expect(!result.ok && result.errors).toEqual({ institucionId: "Falta la institución", sedeId: "Falta la sede" });
  });

  it("acepta los IDs como número (importación)", () => {
    const result = validateUsuarioInput({ ...valid, institucionId: 3, sedeId: 12 });
    expect(result.ok && [result.value.institucionId, result.value.sedeId]).toEqual([3, 12]);
  });

  describe("voluntario natural", () => {
    const natural = {
      tipo: "natural",
      nombre: "Marta Lucía Gómez",
      cedula: "52.123.456",
      email: "",
      horaInicio: "09:00",
      horaFin: "13:00",
      activo: "true",
    };

    it("solo exige datos personales y horario", () => {
      expect(validateUsuarioInput(natural)).toEqual({
        ok: true,
        value: {
          tipo: "natural",
          nombre: "Marta Lucía Gómez",
          cedula: "52123456",
          email: null,
          institucionId: null,
          sedeId: null,
          horasRequeridas: 0,
          fechaInicio: null,
          horaInicio: "09:00",
          horaFin: "13:00",
          activo: true,
          minutosPrevios: 0,
        },
      });
    });

    it("exige hora de llegada y de salida", () => {
      const result = validateUsuarioInput({ ...natural, horaInicio: "", horaFin: "" });
      expect(!result.ok && result.errors).toEqual({
        horaInicio: "Falta la hora de llegada",
        horaFin: "Falta la hora de salida",
      });
    });

    it("descarta los datos de práctica aunque lleguen (p. ej. al cambiar el tipo)", () => {
      const result = validateUsuarioInput({
        ...natural,
        institucionId: "3",
        sedeId: "12",
        horasRequeridas: "240",
        fechaInicio: "2026-08-01",
      });
      expect(result.ok && result.value).toMatchObject({
        institucionId: null,
        sedeId: null,
        horasRequeridas: 0,
        fechaInicio: null,
      });
    });
  });
});

describe("estimateEndDate", () => {
  it("cuenta días hábiles (lunes a viernes) con las horas del horario", () => {
    // 240 h / 4 h por día = 60 días hábiles desde el sábado 1 de agosto de 2026
    // → primer día hábil lunes 3 de agosto; el 60.º es el viernes 23 de octubre.
    expect(estimateEndDate(new Date(2026, 7, 1), 240, "08:00", "12:00")).toEqual(new Date(2026, 9, 23));
  });

  it("redondea hacia arriba un último día parcial", () => {
    // 10 h / 4 h = 2,5 → 3 días hábiles: lunes 3, martes 4, miércoles 5.
    expect(estimateEndDate(new Date(2026, 7, 3), 10, "08:00", "12:00")).toEqual(new Date(2026, 7, 5));
  });

  it("sin horario o sin horas no se puede estimar", () => {
    expect(estimateEndDate(new Date(2026, 7, 1), 240, null, null)).toBeNull();
    expect(estimateEndDate(new Date(2026, 7, 1), 0, "08:00", "12:00")).toBeNull();
  });
});

describe("validateUsuarioInput: horas previas a la app", () => {
  it("con el interruptor apagado no guarda horas previas, aunque el campo traiga algo", () => {
    const result = validateUsuarioInput({ ...valid, horasPrevias: "40" });
    expect(result.ok && result.value.minutosPrevios).toBe(0);
  });

  it("con el interruptor encendido guarda las horas escritas en minutos", () => {
    const result = validateUsuarioInput({ ...valid, tieneHorasPrevias: "on", horasPrevias: "40:30" });
    expect(result.ok && result.value.minutosPrevios).toBe(40 * 60 + 30);
  });

  it("también las guarda en voluntarios naturales", () => {
    const natural = { ...valid, tipo: "natural", tieneHorasPrevias: "on", horasPrevias: "12" };
    const result = validateUsuarioInput(natural);
    expect(result.ok && result.value.minutosPrevios).toBe(12 * 60);
  });

  it("encendido y sin horas válidas, marca el campo", () => {
    const vacio = validateUsuarioInput({ ...valid, tieneHorasPrevias: "on", horasPrevias: " " });
    expect(!vacio.ok && vacio.errors.horasPrevias).toBe("Escribe cuántas horas tenía");
    const malo = validateUsuarioInput({ ...valid, tieneHorasPrevias: "on", horasPrevias: "0" });
    expect(!malo.ok && malo.errors.horasPrevias).toBe("Las horas deben estar entre 0:01 y 5000");
  });
});
