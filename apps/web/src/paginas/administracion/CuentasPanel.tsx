import { useId, useState, type FormEvent } from 'react';
import { api, type CuentaCiudadana } from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Icono } from '../../componentes/iconos';
import { Mensaje } from '../../componentes/Mensaje';
import { useSesion } from '../../sesion/SesionContexto';
import { avisoDeError, AvisoAdminMensaje, CONFLICTO_ADMIN, DialogoMotivo, fechaHora, textoFallo, type AvisoAdmin } from './comun';

const ESTADO: Record<CuentaCiudadana['estado'], string> = {
  activo: 'Activa',
  suspendido: 'Suspendida',
};

/**
 * Cuentas (consolidacion 11, RF22, RF01): una cuenta ciudadana se encuentra solo por su correo exacto; no hay
 * listado ni edicion de datos personales. Suspender o reactivar pide motivo. Invitar administradores reutiliza
 * la activacion por correo.
 */
export function CuentasPanel() {
  const { expirar } = useSesion();
  const idBusqueda = useId();
  const [correo, setCorreo] = useState('');
  const [errorCorreo, setErrorCorreo] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [cuenta, setCuenta] = useState<CuentaCiudadana | null>(null);
  const [resultado, setResultado] = useState<AvisoAdmin | null>(null);
  const [dialogo, setDialogo] = useState(false);

  async function buscar(e: FormEvent) {
    e.preventDefault();
    if (buscando) return;
    const valor = correo.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) {
      setErrorCorreo('Escribe el correo completo de la cuenta.');
      return;
    }
    setErrorCorreo(null);
    setBuscando(true);
    setResultado(null);
    setCuenta(null);
    const r = await api.buscarCuenta(valor);
    setBuscando(false);
    if (r.tipo === 'ok') return setCuenta(r.datos.cuenta);
    if (r.tipo === 'error' && r.estado === 404)
      return setResultado({
        tipo: 'info',
        titulo: 'No hay una cuenta ciudadana con ese correo',
      });
    if (r.tipo === 'error' && r.estado === 422) return setErrorCorreo('Escribe el correo completo de la cuenta.');
    setResultado(avisoDeError(r, expirar));
  }

  async function cambiar(c: CuentaCiudadana, motivo: string): Promise<string | null> {
    const estado = c.estado === 'activo' ? 'suspendido' : 'activo';
    const r = await api.cambiarEstadoCuenta(c.id, estado, motivo);
    if (r.tipo === 'ok') {
      setDialogo(false);
      setCuenta(r.datos.cuenta);
      setResultado({
        tipo: 'exito',
        titulo: estado === 'suspendido' ? 'Cuenta suspendida' : 'Cuenta reactivada',
        texto: estado === 'suspendido' ? 'Se cerraron sus sesiones. Sus reportes se conservan.' : 'La persona puede volver a iniciar sesión.',
      });
      return null;
    }
    const a = avisoDeError(r, expirar);
    if (!a) setDialogo(false);
    return textoFallo(a);
  }

  return (
    <div className="page-stack">
      <section className="panel" aria-labelledby={idBusqueda}>
        <div className="panel-heading">
          <div>
            <span className="eyebrow">Cuentas ciudadanas</span>
            <h2 id={idBusqueda} className="titulo-con-icono">
              <span className="titulo-con-icono__icono" aria-hidden="true">
                <Icono nombre="usuarios" />
              </span>
              Buscar por correo
            </h2>
          </div>
        </div>
        <p className="nota-con-icono">
          <Icono nombre="info" />
          <span>Escribe el correo completo. No hay un listado de ciudadanos y no se editan sus datos.</span>
        </p>
        <form className="busqueda-cuenta" onSubmit={(e) => void buscar(e)} aria-label="Buscar cuenta ciudadana" noValidate>
          <Campo
            etiqueta="Correo de la cuenta"
            type="email"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
            error={errorCorreo ?? undefined}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
          <Boton type="submit" cargando={buscando}>
            <Icono nombre="lupa" />
            {buscando ? 'Buscando…' : 'Buscar'}
          </Boton>
        </form>
        <AvisoAdminMensaje aviso={resultado} onCerrar={() => setResultado(null)} />
        {cuenta ? (
          <div className="cuenta-resultado">
            <div className="cuenta-resultado__fila">
              <span className="avatar-iniciales" aria-hidden="true">
                <Icono nombre="usuario" />
              </span>
              <div className="cuenta-resultado__titulo">
                <strong>{cuenta.nombre}</strong>
                <span>{cuenta.correo}</span>
              </div>
              <ul className="cuenta-resultado__estado" aria-label={`Estado de la cuenta de ${cuenta.nombre}`}>
                <li className={cuenta.estado === 'activo' ? 'estado-chip estado-chip--exito' : 'estado-chip estado-chip--aviso'}>
                  <Icono nombre={cuenta.estado === 'activo' ? 'exito' : 'candado'} />
                  {ESTADO[cuenta.estado]}
                </li>
              </ul>
              <small className="cuenta-resultado__registro">
                <Icono nombre="calendario" />
                Cuenta creada el {fechaHora(cuenta.creadaEn)}
              </small>
              <Boton variante="secundario" onClick={() => setDialogo(true)}>
                <Icono nombre={cuenta.estado === 'activo' ? 'candado' : 'exito'} />
                {cuenta.estado === 'activo' ? 'Suspender' : 'Reactivar'}
              </Boton>
            </div>
            <h3 className="cuenta-resultado__subtitulo">
              <Icono nombre="reloj" />
              Historial de la cuenta
            </h3>
            {cuenta.historial.length ? (
              <div className="table-wrap tabla-historial" role="region" aria-label="Historial de la cuenta" tabIndex={0}>
                <table>
                  <caption className="solo-lectores">Cambios de estado de la cuenta, del más reciente al más antiguo</caption>
                  <thead>
                    <tr>
                      <th scope="col">Fecha y hora</th>
                      <th scope="col">Acción</th>
                      <th scope="col">Motivo</th>
                      <th scope="col">Realizado por</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cuenta.historial.map((h, i) => (
                      <tr key={`${h.creadoEn}-${i}`}>
                        <td>{fechaHora(h.creadoEn)}</td>
                        <td>
                          <span className={h.estadoNuevo === 'suspendido' ? 'estado-chip estado-chip--aviso' : 'estado-chip estado-chip--exito'}>
                            {h.estadoNuevo === 'suspendido' ? 'Suspendida' : 'Reactivada'}
                          </span>
                        </td>
                        <td>{h.motivo}</td>
                        <td>{h.actorNombre ?? 'Administrador'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="empty">Sin cambios de estado registrados.</p>
            )}
          </div>
        ) : null}
      </section>
      <InvitarAdministrador />
      {dialogo && cuenta ? (
        <DialogoMotivo
          titulo={`${cuenta.estado === 'activo' ? 'Suspender' : 'Reactivar'} la cuenta de ${cuenta.nombre}`}
          descripcion={
            cuenta.estado === 'activo'
              ? 'Se cerrarán sus sesiones y no podrá iniciar sesión hasta que se reactive. Sus reportes se conservan.'
              : 'Podrá volver a iniciar sesión con su contraseña.'
          }
          accion={cuenta.estado === 'activo' ? 'Suspender' : 'Reactivar'}
          onConfirmar={(motivo) => cambiar(cuenta, motivo)}
          onCancelar={() => setDialogo(false)}
        />
      ) : null}
    </div>
  );
}

function InvitarAdministrador() {
  const { expirar } = useSesion();
  const id = useId();
  const [datos, setDatos] = useState({ nombre: '', correo: '' });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<AvisoAdmin | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    setEnviando(true);
    setAviso(null);
    const r = await api.invitarAdministrador(datos.nombre.trim(), datos.correo.trim());
    setEnviando(false);
    if (r.tipo === 'ok') {
      setAviso({
        tipo: 'exito',
        titulo: 'Invitación enviada',
        texto: `Enviamos el enlace de activación a ${datos.correo.trim()}.`,
      });
      setDatos({ nombre: '', correo: '' });
      setErrores({});
      return;
    }
    if (r.tipo === 'error' && r.estado === 422) return setErrores(r.campos ?? {});
    if (r.tipo === 'error' && r.codigo === 'CORREO_NO_DISPONIBLE') return setErrores({ correo: CONFLICTO_ADMIN.CORREO_NO_DISPONIBLE! });
    setAviso(avisoDeError(r, expirar));
  }

  return (
    <section className="panel" aria-labelledby={id}>
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Administradores</span>
          <h2 id={id} className="titulo-con-icono">
            <span className="titulo-con-icono__icono" aria-hidden="true">
              <Icono nombre="escudo" />
            </span>
            Invitar administrador
          </h2>
        </div>
      </div>
      <Mensaje tipo="info">La persona recibirá un enlace para definir su contraseña. Tendrá los mismos permisos que tú.</Mensaje>
      <AvisoAdminMensaje aviso={aviso} onCerrar={() => setAviso(null)} />
      <form className="invitar-administrador" onSubmit={(e) => void enviar(e)} aria-label="Invitar administrador" noValidate>
        <Campo
          etiqueta="Nombre"
          value={datos.nombre}
          onChange={(e) => setDatos((x) => ({ ...x, nombre: e.target.value }))}
          error={errores.nombre}
          maxLength={100}
          autoComplete="off"
        />
        <Campo
          etiqueta="Correo"
          type="email"
          value={datos.correo}
          onChange={(e) => setDatos((x) => ({ ...x, correo: e.target.value }))}
          error={errores.correo}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
        <Boton type="submit" cargando={enviando}>
          <Icono nombre="enlace" />
          {enviando ? 'Invitando…' : 'Invitar'}
        </Boton>
      </form>
    </section>
  );
}
