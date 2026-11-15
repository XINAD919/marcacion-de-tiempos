import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { opcionesVisibles } from "@/lib/catalogo/nombres";
import type { SedeOpcion } from "@/lib/catalogo/sede";
import { textoUltimaActividad } from "@/lib/kioskoTiempo";
import { nombreKiosko } from "@/lib/kioskos";
import type { KioskoDadoDeBaja, KioskoFila } from "@/lib/server/kioskoService";
import { DarDeBajaDialog } from "./dar-de-baja-dialog";
import { KioskoDialog } from "./kiosko-dialog";

const fechaBaja = new Intl.DateTimeFormat("es-CO", {
  timeZone: "America/Bogota",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

function avisoSinRegistrar(n: number): string {
  return n === 1
    ? "Hay 1 kiosko sin registrar. Puede marcar, pero hasta que le asignes un número no sabrás desde qué punto marcó cada persona."
    : `Hay ${n} kioskos sin registrar. Pueden marcar, pero hasta que les asignes un número no sabrás desde qué punto marcó cada persona.`;
}

/** Configuración › Kioskos: los equipos de marcación que se han detectado. */
export function KioskosPanel({
  kioskos,
  dadosDeBaja,
  sedes,
  ahora,
}: {
  /** Solo los activos: los dados de baja no cuentan. */
  kioskos: KioskoFila[];
  dadosDeBaja: KioskoDadoDeBaja[];
  sedes: SedeOpcion[];
  ahora: Date;
}) {
  const enLinea = kioskos.filter((kiosko) => kiosko.enLinea).length;
  const sinRegistrar = kioskos.filter((kiosko) => kiosko.numero === null).length;

  return (
    <section aria-labelledby="kioskos-titulo" className="overflow-hidden rounded-xl border border-border bg-white">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-6 pt-5.5 pb-4">
        <h2 id="kioskos-titulo" className="text-[17px] font-bold text-navy">
          Kioskos
        </h2>
        {kioskos.length > 0 && (
          <p className="text-[13.5px] text-muted-foreground tabular-nums">
            {plural(kioskos.length, "kiosko", "kioskos")} · {enLinea} en línea
          </p>
        )}
      </div>

      {sinRegistrar > 0 && (
        <p
          role="status"
          className="mx-6 mb-4 rounded-lg border border-brand-amber bg-brand-amber/15 px-4 py-3 text-sm leading-normal text-brand-amber-ink"
        >
          {avisoSinRegistrar(sinRegistrar)}
        </p>
      )}

      {kioskos.length === 0 ? (
        <p className="border-t border-navy/10 px-6 py-5 text-[14px] text-muted-foreground">
          Aún no hay kioskos. Aparecen solos cuando un equipo abre la pantalla de marcación (/marcacion).
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kiosko</TableHead>
              <TableHead>Sede</TableHead>
              <TableHead>IP</TableHead>
              <TableHead>Última actividad</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">
                <span className="sr-only">Acciones</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {kioskos.map((kiosko) => (
              <TableRow key={kiosko.id}>
                {/* Sin número, «Sin registrar» ya lo dice la píldora de Estado. */}
                <TableCell className="font-medium tabular-nums">
                  {kiosko.numero === null ? <span className="text-muted-foreground">—</span> : nombreKiosko(kiosko.numero)}
                </TableCell>
                <TableCell className="text-navy/75">{kiosko.sedeNombre ?? "—"}</TableCell>
                <TableCell className="text-navy/75 tabular-nums">{kiosko.ip}</TableCell>
                <TableCell className="text-navy/75 tabular-nums">
                  {textoUltimaActividad(new Date(kiosko.ultimaActividad), ahora)}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {kiosko.enLinea ? (
                      <Badge variant="activo">En línea</Badge>
                    ) : (
                      <Badge variant="inactivo">Sin conexión</Badge>
                    )}
                    {kiosko.numero === null && <Badge variant="sin-rostro">Sin registrar</Badge>}
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
                    <KioskoDialog
                      kiosko={kiosko}
                      sedes={opcionesVisibles(sedes, kiosko.sedeId).map((sede) => ({
                        value: String(sede.id),
                        label: sede.nombre,
                        meta: sede.activa ? undefined : "inactiva",
                      }))}
                    />
                    <DarDeBajaDialog kiosko={kiosko} />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {dadosDeBaja.length > 0 && (
        <div className="border-t border-navy/10 bg-bone-2 px-6 py-4">
          <h3 id="kioskos-baja-titulo" className="text-[11.5px] font-semibold tracking-[.08em] text-navy/70 uppercase">
            Dados de baja
          </h3>
          <ul aria-labelledby="kioskos-baja-titulo" className="mt-2 flex flex-col gap-1.5">
            {dadosDeBaja.map((kiosko) => (
              <li key={kiosko.id} className="flex flex-wrap gap-x-3 gap-y-0.5 text-[13.5px] text-navy/75 tabular-nums">
                <span className="font-medium text-navy">
                  {kiosko.numero === null ? "Sin registrar" : nombreKiosko(kiosko.numero)}
                </span>
                <span>{kiosko.ip}</span>
                <span>Dado de baja el {fechaBaja.format(new Date(kiosko.dadoDeBajaEn))}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
