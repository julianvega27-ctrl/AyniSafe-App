import { useId, useState, type FormEvent } from 'react';
import { api, type ContactoAdministracion, type ContactosAdministracion, type DatosContacto, type DistritoCatalogo, type InstitucionContacto } from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { Campo, CampoSeleccion } from '../../componentes/Campo';
import { SelectorFecha } from '../../componentes/SelectorPeriodo';
import { Icono } from '../../componentes/iconos';
import { Mensaje } from '../../componentes/Mensaje';
import { useSesion } from '../../sesion/SesionContexto';
import { avisoDeError, AvisoAdminMensaje, EstadoCarga, fechaHora, useCargaAdmin, type AvisoAdmin } from './comun';

const INSTITUCIONES: readonly (readonly [InstitucionContacto, string])[] = [
  ['pnp', 'PNP'],
  ['bomberos', 'Bomberos'],
  ['samu', 'SAMU'],
  ['serenazgo', 'Serenazgo'],
  ['otra', 'Otra institución'],
];
const NOMBRE_INSTITUCION = Object.fromEntries(INSTITUCIONES) as Record<InstitucionContacto, string>;
const ACCION: Record<ContactosAdministracion['historial'][number]['accion'], string> = {
  crear: 'creado',
  editar: 'editado',
  desactivar: 'desactivado',
  reactivar: 'reactivado',
};
export const TODO_EL_PILOTO = 'Todo el piloto';

interface Valores {
  institucion: InstitucionContacto | '';
  nombre: string;
  numero: string;
  distritoId: string;
  fuente: string;
  verificadoEn: string;
}

const VACIO: Valores = { institucion: '', nombre: '', numero: '', distritoId: '', fuente: '', verificadoEn: '' };
const aValores = (c: ContactoAdministracion): Valores => ({
  institucion: c.institucion,
  nombre: c.nombre,
  numero: c.numero,
  distritoId: c.distritoId ?? '',
  fuente: c.fuente,
  verificadoEn: c.verificadoEn,
});
const aDatos = (v: Valores): DatosContacto => ({
  institucion: v.institucion as InstitucionContacto,
  nombre: v.nombre,
  numero: v.numero,
  distritoId: v.distritoId || null,
  fuente: v.fuente,
  verificadoEn: v.verificadoEn,
});

/** Agrupa como la app: todo el piloto primero y luego cada distrito, en el orden que ya trae la API. */
export function agruparPorCobertura<T extends { readonly cobertura: string }>(lista: readonly T[]): { readonly cobertura: string; readonly contactos: readonly T[] }[] {
  const grupos: { cobertura: string; contactos: T[] }[] = [];
  for (const c of lista) {
    const g = grupos.find((x) => x.cobertura === c.cobertura);
    if (g) g.contactos.push(c);
    else grupos.push({ cobertura: c.cobertura, contactos: [c] });
  }
  return grupos;
}

/**
 * Contactos (consolidacion 11, RF25, RF36): numeros de emergencia que la app muestra con «Llamar al <numero>».
 * Se publican al guardar, sin motivo ni borrador; el historial registra quien y cuando. No se borran.
 */
export function ContactosPanel() {
  const { expirar } = useSesion();
  const [carga, recargar] = useCargaAdmin((senal) => api.contactosAdministrador(senal));
  const [distritos, recargarDistritos] = useCargaAdmin((senal) => api.distritos(senal));
  const [edicion, setEdicion] = useState<ContactoAdministracion | null>(null);
  const [aviso, setAviso] = useState<AvisoAdmin | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  async function cambiarEstado(c: ContactoAdministracion) {
    setOcupado(c.id);
    setAviso(null);
    const r = await api.cambiarContacto(c.id, { activo: !c.activo });
    setOcupado(null);
    if (r.tipo === 'ok') {
      setAviso({
        tipo: 'exito',
        titulo: r.datos.contacto.activo ? `«${c.nombre}» reactivado` : `«${c.nombre}» desactivado`,
        texto: r.datos.contacto.activo ? 'Vuelve a mostrarse en la app.' : 'Ya no se muestra en la app.',
      });
      recargar();
    } else setAviso(avisoDeError(r, expirar));
  }

  return (
    <div className="page-stack">
      <Mensaje tipo="info" titulo="Qué ve el ciudadano">
        La app muestra los contactos activos agrupados: primero los de todo el piloto y luego los de cada distrito. Al tocar «Llamar» se abre el marcador con el
        número listo; la llamada no se inicia sola. Publica solo números verificados.
      </Mensaje>
      <AvisoAdminMensaje aviso={aviso} onCerrar={() => setAviso(null)} />
      <EstadoCarga carga={distritos} recargar={recargarDistritos} texto="Cargando los distritos…">
        {(d: { distritos: readonly DistritoCatalogo[] }) => (
          <FormularioContacto
            key={edicion?.id ?? 'nuevo'}
            distritos={d.distritos}
            contacto={edicion}
            onCancelar={() => setEdicion(null)}
            onGuardado={(c, nuevo) => {
              setEdicion(null);
              setAviso({ tipo: 'exito', titulo: nuevo ? `«${c.nombre}» agregado` : `«${c.nombre}» actualizado`, texto: 'La app lo mostrará en unos minutos.' });
              recargar();
            }}
          />
        )}
      </EstadoCarga>
      <EstadoCarga carga={carga} recargar={recargar} texto="Cargando los contactos…">
        {(d: ContactosAdministracion) => (
          <>
            <section className="panel" aria-labelledby="titulo-contactos">
              <div className="panel-heading">
                <div>
                  <span className="eyebrow">Publicados al guardar</span>
                  <h2 id="titulo-contactos">Contactos de emergencia</h2>
                </div>
              </div>
              {d.contactos.length === 0 ? <p className="empty">Todavía no hay contactos. La app muestra que aún no están disponibles.</p> : null}
              {agruparPorCobertura(d.contactos).map((g) => (
                <div key={g.cobertura}>
                  <h3>{g.cobertura}</h3>
                  {/* Ajustes Sprint 2: rejilla de columnas iguales, estado arriba, filas etiqueta/valor y acciones al pie. */}
                  <ul className="cards cards--rejilla cards--rejilla-ancha" aria-label={`Contactos de ${g.cobertura}`}>
                    {g.contactos.map((c) => (
                      <li key={c.id} className="mini-card">
                        <div className="mini-card__cabecera">
                          <ul className="estados" aria-label={`Estado de ${c.nombre}`}>
                            <li className={c.activo ? 'pill' : 'pill warn'}>
                              <Icono nombre={c.activo ? 'exito' : 'candado'} />
                              {c.activo ? 'Activo' : 'Inactivo'}
                            </li>
                          </ul>
                          <strong>{c.nombre}</strong>
                        </div>
                        <dl className="kv kv--tarjeta">
                          <dt>Institución</dt>
                          <dd>{NOMBRE_INSTITUCION[c.institucion]}</dd>
                          <dt>Número</dt>
                          <dd>{c.numero}</dd>
                          <dt>Fuente</dt>
                          <dd>{c.fuente}</dd>
                          <dt>Verificado</dt>
                          <dd>{fechaCorta(c.verificadoEn)}</dd>
                        </dl>
                        <div className="acciones-tarjeta mini-card__acciones">
                          <Boton variante="secundario" aria-label={`Editar ${c.nombre}`} onClick={() => setEdicion(c)}>
                            Editar
                          </Boton>
                          <Boton
                            variante="secundario"
                            aria-label={`${c.activo ? 'Desactivar' : 'Reactivar'} ${c.nombre}`}
                            cargando={ocupado === c.id}
                            onClick={() => void cambiarEstado(c)}
                          >
                            {c.activo ? 'Desactivar' : 'Reactivar'}
                          </Boton>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
            <section className="panel" aria-labelledby="titulo-historial-contactos">
              <div className="panel-heading">
                <h2 id="titulo-historial-contactos">Historial de cambios</h2>
              </div>
              {d.historial.length === 0 ? (
                <p className="empty">Todavía no hay cambios.</p>
              ) : (
                <ul className="cards" aria-label="Historial de contactos">
                  {d.historial.map((h, i) => (
                    <li key={`${h.creadoEn}-${i}`} className="mini-card">
                      <strong>
                        {h.contacto}: {ACCION[h.accion]}
                      </strong>
                      <small>
                        {fechaHora(h.creadoEn)} · {h.actorNombre ?? 'Administrador'}
                      </small>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </EstadoCarga>
    </div>
  );
}

/** «2026-11-29» → «29/11/2026», como el resto de fechas del panel. */
function fechaCorta(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split('-');
  return a && m && d ? `${d}/${m}/${a}` : iso;
}

function FormularioContacto({
  distritos,
  contacto,
  onCancelar,
  onGuardado,
}: {
  distritos: readonly DistritoCatalogo[];
  contacto: ContactoAdministracion | null;
  onCancelar: () => void;
  onGuardado: (c: ContactoAdministracion, nuevo: boolean) => void;
}) {
  const { expirar } = useSesion();
  const id = useId();
  const [v, setV] = useState<Valores>(contacto ? aValores(contacto) : VACIO);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<AvisoAdmin | null>(null);
  const campo = (k: keyof Valores) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const locales: Record<string, string> = {};
    if (!v.institucion) locales.institucion = 'Elige la institución.';
    if (!v.verificadoEn) locales.verificadoEn = 'Indica la fecha de verificación.';
    setErrores(locales);
    if (Object.keys(locales).length) return;
    setEnviando(true);
    setAviso(null);
    const datos = aDatos(v);
    let cambios: Partial<DatosContacto> = datos;
    if (contacto) {
      // Solo los campos cambiados: el historial registra una edicion real.
      const antes = aDatos(aValores(contacto));
      cambios = Object.fromEntries(Object.entries(datos).filter(([k, x]) => antes[k as keyof DatosContacto] !== x));
      if (Object.keys(cambios).length === 0) {
        setEnviando(false);
        setAviso({ tipo: 'info', titulo: 'No hay cambios que guardar' });
        return;
      }
    }
    const r = contacto ? await api.cambiarContacto(contacto.id, cambios) : await api.crearContacto(datos);
    setEnviando(false);
    if (r.tipo === 'ok') return onGuardado(r.datos.contacto, !contacto);
    if (r.tipo === 'error' && r.estado === 422 && r.campos) {
      setErrores({ ...r.campos });
      if (r.campos.cuerpo) setAviso({ tipo: 'error', titulo: 'Revisa los datos', texto: r.campos.cuerpo });
      return;
    }
    setAviso(avisoDeError(r, expirar));
  }

  return (
    <section className="panel" aria-labelledby={id}>
      <div className="panel-heading">
        <h2 id={id}>{contacto ? `Editar «${contacto.nombre}»` : 'Agregar contacto'}</h2>
      </div>
      <AvisoAdminMensaje aviso={aviso} onCerrar={() => setAviso(null)} />
      <form className="form-grid compact" onSubmit={(e) => void guardar(e)} aria-labelledby={id} noValidate>
        <CampoSeleccion etiqueta="Institución" data-vacio={v.institucion === ''} value={v.institucion} onChange={campo('institucion')} error={errores.institucion}>
          <option value="">Elige la institución</option>
          {INSTITUCIONES.map(([k, t]) => (
            <option key={k} value={k}>
              {t}
            </option>
          ))}
        </CampoSeleccion>
        <Campo
          etiqueta="Nombre visible"
          placeholder="Central PNP"
          value={v.nombre}
          onChange={campo('nombre')}
          error={errores.nombre}
          maxLength={80}
          autoComplete="off"
        />
        <Campo
          etiqueta="Número"
          placeholder="105"
          inputMode="tel"
          value={v.numero}
          onChange={campo('numero')}
          error={errores.numero}
          autoComplete="off"
        />
        <CampoSeleccion etiqueta="Cobertura" value={v.distritoId} onChange={campo('distritoId')} error={errores.distritoId}>
          <option value="">{TODO_EL_PILOTO}</option>
          {distritos.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nombre}
            </option>
          ))}
        </CampoSeleccion>
        <Campo
          etiqueta="Fuente de verificación"
          placeholder="Directorio oficial de la PNP"
          value={v.fuente}
          onChange={campo('fuente')}
          error={errores.fuente}
          maxLength={200}
        />
        <SelectorFecha etiqueta="Fecha de verificación" valor={v.verificadoEn} onChange={(valor) => setV((x) => ({ ...x, verificadoEn: valor }))} error={errores.verificadoEn} />
        <div className="acciones-tarjeta form-grid__completo">
          <Boton type="submit" cargando={enviando}>
            {contacto ? 'Guardar cambios' : 'Guardar contacto'}
          </Boton>
          {contacto ? (
            <Boton variante="secundario" onClick={onCancelar} disabled={enviando}>
              Cancelar
            </Boton>
          ) : null}
        </div>
      </form>
    </section>
  );
}
