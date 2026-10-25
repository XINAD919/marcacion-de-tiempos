import { describe, expect, it } from "vitest";
import { NAV_SECTIONS, isNavItemActive, type NavItem } from "./nav-config";

describe("isNavItemActive", () => {
  const configuracion: NavItem = { id: "c", label: "Configuración", href: "/admin/administradores" };

  it("marca activo el ítem en su propia ruta y en sus subrutas", () => {
    expect(isNavItemActive(configuracion, "/admin/administradores")).toBe(true);
    expect(isNavItemActive(configuracion, "/admin/administradores/123")).toBe(true);
  });

  it("no confunde rutas que solo comparten el prefijo de texto", () => {
    expect(isNavItemActive(configuracion, "/admin/administradores-antiguos")).toBe(false);
  });

  it("usa `match` cuando el ítem aún no tiene pantalla propia", () => {
    const enrolamiento: NavItem = { id: "e", label: "Enrolamiento", href: null, match: ["/admin/enrolar"] };
    expect(isNavItemActive(enrolamiento, "/admin/enrolar/abc")).toBe(true);
    expect(isNavItemActive(enrolamiento, "/admin/administradores")).toBe(false);
  });

  it("un ítem sin ruta ni `match` nunca está activo", () => {
    expect(isNavItemActive({ id: "r", label: "Reportes", href: null }, "/admin")).toBe(false);
  });
});

describe("Marcaciones de hoy", () => {
  const item = NAV_SECTIONS.flatMap((s) => s.items).find((i) => i.id === "marcaciones");

  it("tiene pantalla propia en el menú", () => {
    expect(item?.href).toBe("/admin/marcaciones");
  });

  it("está activo en /admin/marcaciones", () => {
    expect(item && isNavItemActive(item, "/admin/marcaciones")).toBe(true);
  });
});

describe("Reportes en el menú", () => {
  const items = NAV_SECTIONS.flatMap((s) => s.items);
  const asistencia = items.find((i) => i.id === "reportes-asistencia");
  const cumplimiento = items.find((i) => i.id === "reportes-cumplimiento");

  it("cada reporte tiene su propio ítem", () => {
    expect(asistencia?.href).toBe("/admin/reportes");
    expect(cumplimiento?.href).toBe("/admin/reportes/cumplimiento");
  });

  it("Asistencia solo está activo en su ruta, no en la de Cumplimiento", () => {
    expect(asistencia && isNavItemActive(asistencia, "/admin/reportes")).toBe(true);
    expect(asistencia && isNavItemActive(asistencia, "/admin/reportes/cumplimiento")).toBe(false);
  });

  it("Consolidado y Constancias tienen ítem propio; una constancia individual marca Constancias", () => {
    const consolidado = items.find((i) => i.id === "reportes-consolidado");
    const constancias = items.find((i) => i.id === "reportes-constancias");
    expect(consolidado?.href).toBe("/admin/reportes/consolidado");
    expect(constancias && isNavItemActive(constancias, "/admin/reportes/constancias/abc")).toBe(true);
    expect(asistencia && isNavItemActive(asistencia, "/admin/reportes/constancias/abc")).toBe(false);
  });

  it("Auditoría tiene ítem propio bajo ANÁLISIS, después de Constancias", () => {
    const analisis = NAV_SECTIONS.find((s) => s.id === "analisis")!;
    const ids = analisis.items.map((i) => i.id);
    expect(ids.indexOf("reportes-auditoria")).toBe(ids.indexOf("reportes-constancias") + 1);
    const auditoria = items.find((i) => i.id === "reportes-auditoria");
    expect(auditoria?.href).toBe("/admin/reportes/auditoria");
    expect(auditoria && isNavItemActive(auditoria, "/admin/reportes/auditoria")).toBe(true);
    expect(asistencia && isNavItemActive(asistencia, "/admin/reportes/auditoria")).toBe(false);
  });

  it("Cumplimiento está activo en su ruta y no en Asistencia", () => {
    expect(cumplimiento && isNavItemActive(cumplimiento, "/admin/reportes/cumplimiento")).toBe(true);
    expect(cumplimiento && isNavItemActive(cumplimiento, "/admin/reportes")).toBe(false);
  });
});
