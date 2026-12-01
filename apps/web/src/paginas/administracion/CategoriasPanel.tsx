import { useState } from 'react';
import { api, type CategoriaCatalogo, type CategoriasAdministracion } from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { Icono } from '../../componentes/iconos';
import { Mensaje } from '../../componentes/Mensaje';
import { useSesion } from '../../sesion/SesionContexto';
import { avisoDeError, AvisoAdminMensaje, DialogoMotivo, EstadoCarga, fechaHora, textoFallo, useCargaAdmin, type AvisoAdmin } from './comun';

/**
 * Categorias (consolidacion 11, RF23): las 16 categorias con su estado y su historial. Solo se activan o
 * desactivan con motivo; no se crean, renombran ni borran. El estado va en texto ademas de icono.
 */
export function CategoriasPanel() {
  const { expirar } = useSesion();
  const [carga, recargar] = useCargaAdmin((senal) => api.categoriasAdministrador(senal));
  const [seleccion, setSeleccion] = useState<CategoriaCatalogo | null>(null);
  const [aviso, setAviso] = useState<AvisoAdmin | null>(null);

  async function confirmar(c: CategoriaCatalogo, motivo: string): Promise<string | null> {
    const r = await api.cambiarCategoria(c.id, !c.activa, motivo);
    if (r.tipo === 'ok') {
      setSeleccion(null);
      setAviso({
        tipo: 'exito',
        titulo: r.datos.categoria.activa ? `«${c.nombre}» quedó activa` : `«${c.nombre}» quedó inactiva`,
        texto: r.datos.categoria.activa
          ? 'Vuelve a ofrecerse en los reportes nuevos.'
          : 'Deja de ofrecerse en los reportes nuevos. Lo ya registrado no cambia.',
      });
      recargar();
      return null;
    }
    const a = avisoDeError(r, expirar);
    if (!a) setSeleccion(null);
    return textoFallo(a);
  }

  return (
    <div className="page-stack">
      <Mensaje tipo="info" titulo="Qué cambia al desactivar">
        Una categoría inactiva no se ofrece en los reportes nuevos ni en la corrección de categoría. Los incidentes, las competencias de las sedes y los
        indicadores que ya la usan no cambian. Crear o renombrar categorías no se hace desde el panel.
      </Mensaje>
      <AvisoAdminMensaje aviso={aviso} onCerrar={() => setAviso(null)} />
      <EstadoCarga carga={carga} recargar={recargar} texto="Cargando las categorías…">
        {(d: CategoriasAdministracion) => (
          <>
            <section className="panel" aria-labelledby="titulo-categorias">
              <div className="panel-heading">
                <div>
                  <span className="eyebrow">Catálogo</span>
                  <h2 id="titulo-categorias">Categorías de incidentes</h2>
                </div>
              </div>
              <ul className="cards" aria-label="Categorías">
                {d.categorias.map((c) => (
                  <li key={c.id} className="mini-card">
                    <strong>{c.nombre}</strong>
                    <ul className="estados" aria-label={`Estado de ${c.nombre}`}>
                      <li className={c.activa ? 'pill' : 'pill warn'}>
                        <Icono nombre={c.activa ? 'exito' : 'candado'} />
                        {c.activa ? 'Activa' : 'Inactiva'}
                      </li>
                    </ul>
                    <div className="acciones-tarjeta">
                      <Boton variante="secundario" aria-label={`${c.activa ? 'Desactivar' : 'Activar'} ${c.nombre}`} onClick={() => setSeleccion(c)}>
                        {c.activa ? 'Desactivar' : 'Activar'}
                      </Boton>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            <section className="panel" aria-labelledby="titulo-historial-categorias">
              <div className="panel-heading">
                <h2 id="titulo-historial-categorias">Historial de cambios</h2>
              </div>
              {d.historial.length === 0 ? (
                <p className="empty">Todavía no se activó ni desactivó ninguna categoría.</p>
              ) : (
                <ul className="cards" aria-label="Historial de cambios de categorías">
                  {d.historial.map((h, i) => (
                    <li key={`${h.creadoEn}-${i}`} className="mini-card">
                      <strong>
                        {h.categoria}: {h.activa ? 'activada' : 'desactivada'}
                      </strong>
                      <span>{h.motivo}</span>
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
      {seleccion ? (
        <DialogoMotivo
          titulo={`${seleccion.activa ? 'Desactivar' : 'Activar'} «${seleccion.nombre}»`}
          descripcion={
            seleccion.activa
              ? 'Dejará de ofrecerse en los reportes nuevos y en la corrección de categoría.'
              : 'Volverá a ofrecerse en los reportes nuevos y en la corrección de categoría.'
          }
          accion={seleccion.activa ? 'Desactivar' : 'Activar'}
          onConfirmar={(motivo) => confirmar(seleccion, motivo)}
          onCancelar={() => setSeleccion(null)}
        />
      ) : null}
    </div>
  );
}
