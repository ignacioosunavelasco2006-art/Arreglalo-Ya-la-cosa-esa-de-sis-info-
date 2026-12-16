import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import { Usuario } from '../entities/usuario.entity';
import { PerfilTrabajador } from '../entities/perfil-trabajador.entity';
import { DocumentoTrabajador } from '../entities/documento-trabajador.entity';
import { TrabajadorCategoria } from '../entities/trabajador-categoria.entity';
import { TrabajadorZona } from '../entities/trabajador-zona.entity';
import { DisponibilidadTrabajador } from '../entities/disponibilidad-trabajador.entity';
import { Inspeccion } from '../entities/inspeccion.entity';

import { SistemaService } from '../sistema/sistema.service';
import { UsuariosService } from '../usuarios/usuarios.service';
import { manejarErrorBd } from '../common/utilidades';

import { CrearPerfilTrabajadorDto } from './dto/crear-perfil-trabajador.dto';
import { ActualizarPerfilTrabajadorDto } from './dto/actualizar-perfil-trabajador.dto';
import { SubirDocumentoDto } from './dto/subir-documento.dto';
import { RevisarPerfilDto } from './dto/revisar-perfil.dto';
import { AsignarCategoriasDto } from './dto/asignar-categorias.dto';
import { AsignarZonasDto } from './dto/asignar-zonas.dto';
import { CrearDisponibilidadDto } from './dto/crear-disponibilidad.dto';
import { ActualizarDisponibilidadDto } from './dto/actualizar-disponibilidad.dto';
import { CrearInspeccionDto } from './dto/crear-inspeccion.dto';
import { RegistrarResultadoDto } from './dto/registrar-resultado.dto';
import { ReprogramarInspeccionDto } from './dto/reprogramar-inspeccion.dto';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { randomUUID } from 'crypto';
const REGEX_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface FiltrosBusqueda {
  categoria?: number;
  zona?: number;
  calificacion_min?: number;
  q?: string;
  disponibles?: boolean;
}

@Injectable()
export class TrabajadoresService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly sistema: SistemaService,
    private readonly usuariosService: UsuariosService,
    @InjectRepository(Usuario)
    private readonly usuarioRepository: Repository<Usuario>,
    @InjectRepository(PerfilTrabajador)
    private readonly perfilRepository: Repository<PerfilTrabajador>,
    @InjectRepository(DocumentoTrabajador)
    private readonly documentoRepository: Repository<DocumentoTrabajador>,
    @InjectRepository(TrabajadorCategoria)
    private readonly categoriaRepository: Repository<TrabajadorCategoria>,
    @InjectRepository(TrabajadorZona)
    private readonly zonaRepository: Repository<TrabajadorZona>,
    @InjectRepository(DisponibilidadTrabajador)
    private readonly disponibilidadRepository: Repository<DisponibilidadTrabajador>,
    @InjectRepository(Inspeccion)
    private readonly inspeccionRepository: Repository<Inspeccion>,
  ) {}

  // ===============================================================
  // MI PERFIL (RF-04, CU-04): siempre el trabajador del token
  // ===============================================================

  async crearPerfil(idUsuario: number, dto: CrearPerfilTrabajadorDto) {
    // Se consulta la BD y no el token: así funciona justo después de activar la función.
    const roles = await this.rolesDe(idUsuario);
    if (!roles.includes('trabajador')) {
      throw new ForbiddenException(
        'Primero activa la función de trabajador (POST /usuarios/mi-cuenta/funciones/trabajador)',
      );
    }

    if (await this.perfilRepository.existsBy({ id_usuario: idUsuario })) {
      throw new ConflictException('Ya tienes un perfil de trabajador');
    }

    const carnet = dto.carnet_identidad.trim().toUpperCase();
    if (await this.perfilRepository.existsBy({ carnet_identidad: carnet })) {
      throw new ConflictException('El carnet de identidad ya está registrado');
    }

    try {
      const guardado = await this.perfilRepository.save(
        this.perfilRepository.create({
          id_usuario: idUsuario,
          carnet_identidad: carnet,
          descripcion: dto.descripcion ?? null,
          anios_experiencia: dto.anios_experiencia ?? 0,
          foto_perfil: dto.foto_perfil ?? null,
        }),
      );
      await this.sistema.auditar(idUsuario, 'perfil_trabajador_creado', 'perfiles_trabajador', idUsuario);
      return this.formatearPerfil(guardado);
    } catch (error) {
      manejarErrorBd(error, 'El carnet de identidad ya está registrado');
    }
  }

  // Vista privada completa (el trabajador ve su estado y el motivo si fue observado)
  async obtenerMiPerfil(idUsuario: number) {
    const perfil = await this.buscarPerfil(idUsuario);
    return {
      ...this.formatearPerfil(perfil),
      ...(await this.cargarRelaciones(idUsuario)),
      documentos: await this.obtenerDocumentos(idUsuario),
      tiene_datos_bancarios: await this.usuariosService.tieneDatosBancarios(idUsuario),
    };
  }

  async miRendimiento(idTrabajador: number, desde?: string, hasta?: string) {
    await this.buscarPerfil(idTrabajador);

    const fechaValida = (fecha?: string) => {
      if (!fecha) return true;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;

      const date = new Date(`${fecha}T00:00:00.000Z`);
      return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === fecha;
    };

    if (!fechaValida(desde) || !fechaValida(hasta)) {
      throw new BadRequestException('Las fechas deben tener formato YYYY-MM-DD');
    }

    if (desde && hasta && desde > hasta) {
      throw new BadRequestException('"desde" no puede ser posterior a "hasta"');
    }

    const params = [idTrabajador, desde ?? null, hasta ?? null];

    const [[trabajos], [cancelaciones], [ingresos], [calificaciones]] =
      await Promise.all([
        this.dataSource.query(
          `SELECT COUNT(*)::int AS trabajos_realizados
            FROM trabajos t
            WHERE t.id_trabajador = $1
              AND t.estado = 'terminado'
              AND ($2::date IS NULL OR COALESCE(t.fecha_cierre, t.fecha_creacion)::date >= $2::date)
              AND ($3::date IS NULL OR COALESCE(t.fecha_cierre, t.fecha_creacion)::date <= $3::date)`,
          params,
        ),
        this.dataSource.query(
          `SELECT COUNT(*)::int AS cancelaciones,
                  COUNT(*) FILTER (WHERE c.cancelado_por = 'trabajador')::int
                    AS canceladas_por_trabajador
            FROM cancelaciones c
            JOIN trabajos t ON t.id_trabajo = c.id_trabajo
            WHERE t.id_trabajador = $1
              AND c.estado = 'aprobada'
              AND ($2::date IS NULL OR c.fecha_solicitud::date >= $2::date)
              AND ($3::date IS NULL OR c.fecha_solicitud::date <= $3::date)`,
          params,
        ),
        this.dataSource.query(
          `SELECT COALESCE(SUM(p.monto), 0)::float AS ingresos
            FROM pagos p
            JOIN trabajos t ON t.id_trabajo = p.id_trabajo
            WHERE t.id_trabajador = $1
              AND p.tipo = 'liquidacion'
              AND p.estado = 'confirmado'
              AND ($2::date IS NULL OR p.fecha_pago::date >= $2::date)
              AND ($3::date IS NULL OR p.fecha_pago::date <= $3::date)`,
          params,
        ),
        this.dataSource.query(
          `SELECT COUNT(*)::int AS total_calificaciones,
                  ROUND(AVG(c.puntaje), 2)::float AS calificacion_promedio
            FROM calificaciones c
            WHERE c.id_trabajador = $1
              AND ($2::date IS NULL OR c.fecha::date >= $2::date)
              AND ($3::date IS NULL OR c.fecha::date <= $3::date)`,
          params,
        ),
      ]);

    const usuario = await this.usuarioRepository.findOneBy({
      id_usuario: idTrabajador,
    });

    if (!usuario) {
      throw new NotFoundException('Usuario no encontrado');
    }

    const promedio =
      calificaciones.calificacion_promedio === null
        ? null
        : Number(calificaciones.calificacion_promedio);

    const totales = {
      trabajos_realizados: Number(trabajos.trabajos_realizados),
      cancelaciones: Number(cancelaciones.cancelaciones),
      ingresos: Number(ingresos.ingresos),
      calificacion_promedio: promedio,
    };

    return {
      filtros: { desde: desde ?? null, hasta: hasta ?? null },
      totales,
      trabajadores: [
        {
          id_usuario: idTrabajador,
          nombres: usuario.nombres,
          apellidos: usuario.apellidos,
          ...totales,
          canceladas_por_trabajador: Number(
            cancelaciones.canceladas_por_trabajador,
          ),
          total_calificaciones: Number(calificaciones.total_calificaciones),
        },
      ],
    };
  }

  async actualizarPerfil(idUsuario: number, dto: ActualizarPerfilTrabajadorDto) {
    const perfil = await this.buscarPerfil(idUsuario);

    if (dto.carnet_identidad !== undefined) {
      const carnet = dto.carnet_identidad.trim().toUpperCase();
      if (carnet !== perfil.carnet_identidad) {
        if (await this.perfilRepository.existsBy({ carnet_identidad: carnet })) {
          throw new ConflictException('El carnet de identidad ya está registrado');
        }
        perfil.carnet_identidad = carnet;
        // Cambiar el carnet de un perfil aprobado obliga a revisarlo de nuevo
        if (perfil.estado_verificacion === 'aprobado') perfil.estado_verificacion = 'pendiente';
      }
    }
    if (dto.anios_experiencia !== undefined) perfil.anios_experiencia = dto.anios_experiencia;
    if (dto.descripcion !== undefined) perfil.descripcion = dto.descripcion;
    if (dto.foto_perfil !== undefined) perfil.foto_perfil = dto.foto_perfil;

    try {
      return this.formatearPerfil(await this.perfilRepository.save(perfil));
    } catch (error) {
      manejarErrorBd(error, 'El carnet de identidad ya está registrado');
    }
  }
  async subirFotoPerfil(idUsuario: number, foto: any) {
  if (!foto) {
    throw new BadRequestException('Debes seleccionar una fotografía');
  }

  const tiposPermitidos = ['image/jpeg', 'image/png', 'image/webp'];

  if (!tiposPermitidos.includes(foto.mimetype)) {
    throw new BadRequestException('Solo se permiten imágenes JPG, PNG o WebP');
  }

  if (foto.size > 5 * 1024 * 1024) {
    throw new BadRequestException('La imagen no puede superar los 5 MB');
  }

  const perfil = await this.buscarPerfil(idUsuario);

  const extensiones: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
  };

  const nombreArchivo = `${randomUUID()}${extensiones[foto.mimetype]}`;

  const carpeta = join(process.cwd(), 'uploads', 'fotos-perfil');

  await mkdir(carpeta, { recursive: true });

  await writeFile(join(carpeta, nombreArchivo), foto.buffer);

  perfil.foto_perfil = `/uploads/fotos-perfil/${nombreArchivo}`;
    const perfilActualizado = await this.perfilRepository.save(perfil);

  return this.formatearPerfil(perfilActualizado);
}

  // CU-04 paso 4: "envía el perfil a revisión". Si falta algo, el sistema no permite enviar.
  async enviarRevision(idUsuario: number) {
    const perfil = await this.buscarPerfil(idUsuario);
    if (perfil.estado_verificacion === 'aprobado') {
      throw new BadRequestException('Tu perfil ya está aprobado');
    }

    const faltantes: string[] = [];
    const tipos = (await this.documentoRepository.find({ where: { id_trabajador: idUsuario } })).map((d) => d.tipo);
    if (!tipos.includes('carnet')) faltantes.push('documento: carnet de identidad');
    if (!tipos.includes('antecedentes')) faltantes.push('documento: certificado de antecedentes');
    if ((await this.categoriaRepository.count({ where: { id_trabajador: idUsuario } })) === 0) {
      faltantes.push('al menos una habilidad (categoría)');
    }
    if ((await this.zonaRepository.count({ where: { id_trabajador: idUsuario } })) === 0) {
      faltantes.push('al menos una zona de cobertura');
    }
    if (!(await this.usuariosService.tieneDatosBancarios(idUsuario))) {
      faltantes.push('datos bancarios');
    }
    if (faltantes.length > 0) {
      throw new BadRequestException({
        message: 'No se puede enviar el perfil: faltan datos',
        faltantes,
      });
    }

    perfil.estado_verificacion = 'pendiente';
    perfil.motivo_rechazo = null;
    await this.perfilRepository.save(perfil);

    await this.sistema.notificarRol(
      'supervisor',
      'perfil_en_revision',
      `Un trabajador (id ${idUsuario}) envió su perfil para revisión.`,
    );
    await this.sistema.auditar(idUsuario, 'perfil_enviado_revision', 'perfiles_trabajador', idUsuario);
    return { mensaje: 'Perfil enviado: quedó pendiente de revisión', estado_verificacion: 'pendiente' };
  }

  // ---------------- Documentos ----------------

  async subirDocumento(idUsuario: number, dto: SubirDocumentoDto) {
    const perfil = await this.buscarPerfil(idUsuario);
    const documento = await this.documentoRepository.save(
      this.documentoRepository.create({
        id_trabajador: idUsuario,
        tipo: dto.tipo,
        ruta_archivo: dto.ruta_archivo,
      }),
    );

    if (perfil.estado_verificacion === 'observado') {
      await this.sistema.auditar(idUsuario, 'documento_corregido', 'documentos_trabajador', documento.id_documento);
    }
    return documento;
  }

  async obtenerDocumentos(idTrabajador: number) {
    await this.buscarPerfil(idTrabajador);
    return this.documentoRepository.find({
      where: { id_trabajador: idTrabajador },
      order: { fecha_subida: 'DESC' },
    });
  }

  // ---------------- Categorías y zonas (RF-05, CU-05) ----------------

  async asignarCategorias(idUsuario: number, dto: AsignarCategoriasDto) {
    await this.buscarPerfil(idUsuario);

    const ids = dto.categorias.map((c) => c.id_categoria);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Hay categorías repetidas');

    try {
      await this.dataSource.transaction(async (m) => {
        await m.delete(TrabajadorCategoria, { id_trabajador: idUsuario });
        await m.save(
          TrabajadorCategoria,
          dto.categorias.map((c) =>
            m.create(TrabajadorCategoria, {
              id_trabajador: idUsuario,
              id_categoria: c.id_categoria,
              precio_estimado: c.precio_estimado ?? null,
            }),
          ),
        );
      });
    } catch (error) {
      this.lanzarSiClaveForanea(error, 'Alguna categoría no existe');
    }
    return this.obtenerMiPerfil(idUsuario);
  }

  async asignarZonas(idUsuario: number, dto: AsignarZonasDto) {
    await this.buscarPerfil(idUsuario);
    if (new Set(dto.ids_zonas).size !== dto.ids_zonas.length) {
      throw new BadRequestException('Hay zonas repetidas');
    }

    try {
      await this.dataSource.transaction(async (m) => {
        await m.delete(TrabajadorZona, { id_trabajador: idUsuario });
        await m.save(
          TrabajadorZona,
          dto.ids_zonas.map((idZona) => m.create(TrabajadorZona, { id_trabajador: idUsuario, id_zona: idZona })),
        );
      });
    } catch (error) {
      this.lanzarSiClaveForanea(error, 'Alguna zona no existe');
    }
    return this.obtenerMiPerfil(idUsuario);
  }

  // ---------------- Disponibilidad (agenda semanal) ----------------

  async crearDisponibilidad(idUsuario: number, dto: CrearDisponibilidadDto) {
    await this.buscarPerfil(idUsuario);
    this.validarHorario(dto.dia_semana, dto.hora_inicio, dto.hora_fin);
    await this.verificarTraslape(idUsuario, dto.dia_semana, dto.hora_inicio, dto.hora_fin);

    return this.disponibilidadRepository.save(
      this.disponibilidadRepository.create({
        id_trabajador: idUsuario,
        dia_semana: dto.dia_semana,
        hora_inicio: dto.hora_inicio,
        hora_fin: dto.hora_fin,
        activa: dto.activa ?? true,
      }),
    );
  }

  async obtenerDisponibilidad(idTrabajador: number) {
    await this.buscarPerfil(idTrabajador);
    return this.disponibilidadRepository.find({
      where: { id_trabajador: idTrabajador },
      order: { dia_semana: 'ASC', hora_inicio: 'ASC' },
    });
  }

  async actualizarDisponibilidad(idUsuario: number, idDisponibilidad: number, dto: ActualizarDisponibilidadDto) {
    const bloque = await this.disponibilidadRepository.findOne({ where: { id_disponibilidad: idDisponibilidad } });
    if (!bloque) throw new NotFoundException('Bloque de disponibilidad no encontrado');
    if (bloque.id_trabajador !== idUsuario) throw new ForbiddenException('Ese bloque no es tuyo');

    const dia = dto.dia_semana ?? bloque.dia_semana;
    const inicio = dto.hora_inicio ?? bloque.hora_inicio.substring(0, 5);
    const fin = dto.hora_fin ?? bloque.hora_fin.substring(0, 5);

    this.validarHorario(dia, inicio, fin);
    await this.verificarTraslape(idUsuario, dia, inicio, fin, idDisponibilidad);

    bloque.dia_semana = dia;
    bloque.hora_inicio = inicio;
    bloque.hora_fin = fin;
    if (dto.activa !== undefined) bloque.activa = dto.activa;
    return this.disponibilidadRepository.save(bloque);
  }

  // ===============================================================
  // CONSULTA PÚBLICA (RF-06, RF-12, CU-06, CU-12)
  // Nunca expone carnet, documentos, motivo de rechazo ni revisor.
  // ===============================================================

  async buscar(filtros: FiltrosBusqueda) {
    const params: unknown[] = [];
    const cond: string[] = ["p.estado_verificacion = 'aprobado'", "u.estado <> 'eliminada'"];

    if (filtros.categoria) {
      params.push(filtros.categoria);
      cond.push(
        `EXISTS (SELECT 1 FROM trabajador_categorias tc
                  WHERE tc.id_trabajador = p.id_usuario AND tc.id_categoria = $${params.length})`,
      );
    }
    if (filtros.zona) {
      params.push(filtros.zona);
      cond.push(
        `EXISTS (SELECT 1 FROM trabajador_zonas tz
                  WHERE tz.id_trabajador = p.id_usuario AND tz.id_zona = $${params.length})`,
      );
    }
    if (filtros.disponibles) {
      cond.push(`u.estado = 'activa'`);
    }
    if (filtros.calificacion_min !== undefined) {
      params.push(filtros.calificacion_min);
      cond.push(`p.calificacion_promedio >= $${params.length}::numeric`);
    }
    if (filtros.q) {
      params.push(`%${filtros.q.trim()}%`);
      cond.push(`(u.nombres ILIKE $${params.length} OR u.apellidos ILIKE $${params.length})`);
    }

    const filas: any[] = await this.dataSource.query(
      `SELECT p.id_usuario, u.nombres, u.apellidos, p.descripcion, p.anios_experiencia,
              p.foto_perfil, p.calificacion_promedio::float AS calificacion_promedio,
              p.total_calificaciones, (u.estado = 'activa') AS disponible
         FROM perfiles_trabajador p
         JOIN usuarios u ON u.id_usuario = p.id_usuario
        WHERE ${cond.join(' AND ')}
        ORDER BY (u.estado = 'activa') DESC, p.calificacion_promedio DESC, p.total_calificaciones DESC
        LIMIT 100`,
      params,
    );

    if (filas.length === 0) {
      return { resultados: [], sugerencia: 'Sin resultados: prueba ampliando los filtros.' };
    }

    const ids = filas.map((f) => f.id_usuario);
    const categorias: any[] = await this.dataSource.query(
      `SELECT tc.id_trabajador, tc.id_categoria, c.nombre, tc.precio_estimado::float AS precio_estimado
         FROM trabajador_categorias tc JOIN categorias_servicio c ON c.id_categoria = tc.id_categoria
        WHERE tc.id_trabajador = ANY($1)`,
      [ids],
    );
    const zonas: any[] = await this.dataSource.query(
      `SELECT tz.id_trabajador, tz.id_zona, z.nombre
         FROM trabajador_zonas tz JOIN zonas z ON z.id_zona = tz.id_zona
        WHERE tz.id_trabajador = ANY($1)`,
      [ids],
    );

    const resultados = filas.map((f) => ({
      ...f,
      estado_disponibilidad: f.disponible ? 'disponible' : 'no disponible',
      etiqueta: f.total_calificaciones === 0 ? 'nuevo' : null,
      categorias: categorias
        .filter((c) => c.id_trabajador === f.id_usuario)
        .map(({ id_categoria, nombre, precio_estimado }) => ({ id_categoria, nombre, precio_estimado })),
      zonas: zonas
        .filter((z) => z.id_trabajador === f.id_usuario)
        .map(({ id_zona, nombre }) => ({ id_zona, nombre })),
    }));

    return { resultados };
  }

  async obtenerPerfilPublico(id: number) {
    const [fila]: any[] = await this.dataSource.query(
      `SELECT p.id_usuario, u.nombres, u.apellidos, p.descripcion, p.anios_experiencia,
              p.foto_perfil, p.calificacion_promedio::float AS calificacion_promedio,
              p.total_calificaciones, (u.estado = 'activa') AS disponible
         FROM perfiles_trabajador p
         JOIN usuarios u ON u.id_usuario = p.id_usuario
        WHERE p.id_usuario = $1 AND p.estado_verificacion = 'aprobado' AND u.estado <> 'eliminada'`,
      [id],
    );
    if (!fila) throw new NotFoundException('Trabajador no encontrado');

    const relaciones = await this.cargarRelaciones(id);

    const comentarios = await this.dataSource.query(
      `SELECT puntaje, comentario, respuesta_trabajador, fecha
         FROM calificaciones
        WHERE id_trabajador = $1 AND comentario IS NOT NULL
        ORDER BY fecha DESC LIMIT 10`,
      [id],
    );
    const [{ n }] = await this.dataSource.query(
      `SELECT COUNT(*)::int AS n FROM trabajos WHERE id_trabajador = $1 AND estado = 'terminado'`,
      [id],
    );

    return {
      ...fila,
      estado_disponibilidad: fila.disponible ? 'disponible' : 'no disponible',
      etiqueta: fila.total_calificaciones === 0 ? 'nuevo' : null,
            ...relaciones,
      trabajos_completados: n,
      comentarios,
    };
  }

  // ===============================================================
  // SUPERVISIÓN (RF-09, CU-09)
  // ===============================================================

  async obtenerCola(estado?: string) {
    const perfiles = await this.perfilRepository.find({
      where: estado
        ? { estado_verificacion: estado }
        : [
            { estado_verificacion: 'pendiente' },
            { estado_verificacion: 'observado' },
          ],
      order: { fecha_creacion: 'ASC' },
    });
    return perfiles.map((p) => this.formatearPerfil(p));
  }

  async obtenerDetalle(id: number) {
    const perfil = await this.buscarPerfil(id);
    return {
      ...this.formatearPerfil(perfil),
      ...(await this.cargarRelaciones(id)),
      documentos: await this.obtenerDocumentos(id),
      tiene_datos_bancarios: await this.usuariosService.tieneDatosBancarios(id),
      inspecciones: await this.obtenerInspecciones(id),
    };
  }

  async revisarPerfil(id: number, dto: RevisarPerfilDto, idSupervisor: number) {
    const perfil = await this.buscarPerfil(id);

    if (dto.estado_verificacion !== 'aprobado' && !dto.motivo_rechazo?.trim()) {
      throw new BadRequestException('Debes indicar el motivo (observación o rechazo)');
    }

    if (dto.estado_verificacion === 'aprobado') {
      const tipos = (
        await this.documentoRepository.find({
          where: { id_trabajador: id },
        })
      ).map((d) => d.tipo);

      if (!tipos.includes('carnet') || !tipos.includes('antecedentes')) {
        throw new BadRequestException(
          'Para aprobar, el trabajador debe tener carnet y antecedentes subidos',
        );
      }

      if (!(await this.usuariosService.tieneDatosBancarios(id))) {
        throw new BadRequestException(
          'El trabajador no registró sus datos bancarios',
        );
      }
    }

    perfil.estado_verificacion = dto.estado_verificacion;
    perfil.id_supervisor_revisor = idSupervisor;
    perfil.fecha_decision = new Date();
    perfil.motivo_rechazo =
      dto.estado_verificacion === 'aprobado'
        ? null
        : (dto.motivo_rechazo ?? null);

    const guardado = await this.perfilRepository.save(perfil);

    const mensajes: Record<string, string> = {
      aprobado: 'Tu perfil fue aprobado: ya apareces en las búsquedas y puedes ofertar.',
      observado: `Tu perfil tiene observaciones: ${dto.motivo_rechazo}`,
      rechazado: `Tu perfil fue rechazado: ${dto.motivo_rechazo}`,
    };

    await this.sistema.notificar(
      id,
      `perfil_${dto.estado_verificacion}`,
      mensajes[dto.estado_verificacion],
    );

    await this.sistema.auditar(
      idSupervisor,
      `perfil_${dto.estado_verificacion}`,
      'perfiles_trabajador',
      id,
      dto.motivo_rechazo ?? null,
    );

    return this.formatearPerfil(guardado);
  }

  // ===============================================================
  // INSPECCIONES (RF-10, CU-10, RN-10)
  // ===============================================================

  async crearInspeccion(
    idTrabajador: number,
    dto: CrearInspeccionDto,
    idSupervisor: number,
  ) {
    await this.buscarPerfil(idTrabajador);

    const rolesSupervisor = await this.rolesDe(dto.id_supervisor_asignado);

    if (
      !rolesSupervisor.includes('supervisor') &&
      !rolesSupervisor.includes('super_supervisor')
    ) {
      throw new BadRequestException(
        'El usuario asignado debe tener el rol de supervisor',
      );
    }

    const fecha = this.convertirFecha(dto.fecha_programada);

    if (fecha.getTime() < Date.now()) {
      throw new BadRequestException(
        'La fecha de la inspección debe ser futura',
      );
    }

    const guardada = await this.inspeccionRepository.save(
      this.inspeccionRepository.create({
        id_trabajador: idTrabajador,
        id_supervisor: idSupervisor,
        id_supervisor_asignado: dto.id_supervisor_asignado,
        fecha_programada: fecha,
      }),
    );

    const cuando = fecha.toISOString().slice(0, 16).replace('T', ' ');

    await this.sistema.notificar(
      dto.id_supervisor_asignado,
      'inspeccion_asignada',
      `Tienes una inspección programada para el ${cuando} (trabajador ${idTrabajador}).`,
    );

    await this.sistema.notificar(
      idTrabajador,
      'inspeccion_programada',
      `Se programó una visita de inspección para el ${cuando}. El costo de transporte del supervisor corre por tu cuenta.`,
    );

    await this.sistema.auditar(
      idSupervisor,
      'inspeccion_programada',
      'inspecciones',
      guardada.id_inspeccion,
    );

    return this.formatearInspeccion(guardada);
  }

  async obtenerInspecciones(idTrabajador: number) {
    const inspecciones = await this.inspeccionRepository.find({
      where: { id_trabajador: idTrabajador },
      order: { fecha_programada: 'DESC' },
    });

    return inspecciones.map((i) => this.formatearInspeccion(i));
  }

  // Inspector: solo ve sus visitas asignadas.
  // Supervisor y Super Supervisor: pueden ver todas.
  async misInspecciones(idUsuario: number, puedeVerTodas = false) {
    const filas: any[] = await this.dataSource.query(
      `SELECT i.id_inspeccion, i.id_trabajador, i.id_supervisor,
              i.id_supervisor_asignado, i.fecha_programada,
              i.estado, i.resultado,
              i.costo_transporte::float AS costo_transporte,
              u.nombres || ' ' || u.apellidos AS trabajador_nombre,
              u.telefono AS trabajador_telefono,
              p.carnet_identidad
         FROM inspecciones i
         JOIN usuarios u ON u.id_usuario = i.id_trabajador
         JOIN perfiles_trabajador p ON p.id_usuario = i.id_trabajador
        WHERE ($1::boolean = TRUE OR i.id_supervisor_asignado = $2)
        ORDER BY i.fecha_programada DESC`,
      [puedeVerTodas, idUsuario],
    );

    return filas;
  }

  // Inspector: registra únicamente inspecciones asignadas a su usuario.
  // Supervisor y Super Supervisor: pueden gestionar todas.
  async registrarResultado(
    idInspeccion: number,
    dto: RegistrarResultadoDto,
    idUsuario: number,
    puedeGestionarTodas = false,
  ) {
    const inspeccion = await this.buscarInspeccion(idInspeccion);

    if (
      !puedeGestionarTodas &&
      inspeccion.id_supervisor_asignado !== idUsuario
    ) {
      throw new ForbiddenException(
        'Esta inspección fue asignada a otro supervisor',
      );
    }

    if (inspeccion.estado === 'realizada') {
      throw new BadRequestException(
        'La inspección ya fue registrada como realizada',
      );
    }

    if (dto.estado === 'realizada') {
      if (!dto.resultado?.trim()) {
        throw new BadRequestException(
          'Debes registrar el resultado de la visita',
        );
      }

      if (dto.costo_transporte === undefined) {
        throw new BadRequestException(
          'Debes registrar el costo de transporte',
        );
      }

      inspeccion.estado = 'realizada';
      inspeccion.resultado = dto.resultado.trim();
      inspeccion.costo_transporte = dto.costo_transporte;
    } else {
      if (!dto.fecha_programada) {
        throw new BadRequestException(
          'Indica la nueva fecha para reprogramar',
        );
      }

      const fecha = this.convertirFecha(dto.fecha_programada);

      if (fecha.getTime() < Date.now()) {
        throw new BadRequestException(
          'La nueva fecha debe ser futura',
        );
      }

      inspeccion.estado = 'reprogramada';
      inspeccion.fecha_programada = fecha;

      if (dto.resultado) {
        inspeccion.resultado = dto.resultado;
      }
    }

    const guardada = await this.inspeccionRepository.save(inspeccion);

    if (dto.estado === 'realizada') {
      await this.sistema.notificar(
        inspeccion.id_trabajador,
        'inspeccion_realizada',
        `Se realizó tu inspección. Costo de transporte a tu cargo: Bs ${Number(dto.costo_transporte).toFixed(2)}.`,
      );

      await this.sistema.notificarRol(
        'supervisor',
        'inspeccion_realizada',
        `Inspección ${idInspeccion} realizada: revisa el resultado y decide la aprobación del trabajador ${inspeccion.id_trabajador}.`,
      );
    } else {
      await this.sistema.notificar(
        inspeccion.id_trabajador,
        'inspeccion_reprogramada',
        'Tu inspección fue reprogramada porque no estabas presente.',
      );
    }

    await this.sistema.auditar(
      idUsuario,
      `inspeccion_${dto.estado}`,
      'inspecciones',
      idInspeccion,
    );

    return this.formatearInspeccion(guardada);
  }

  async reprogramarInspeccion(
    idInspeccion: number,
    dto: ReprogramarInspeccionDto,
    idSupervisor: number,
  ) {
    const inspeccion = await this.buscarInspeccion(idInspeccion);

    if (inspeccion.estado === 'realizada') {
      throw new BadRequestException(
        'No se puede reprogramar una inspección realizada',
      );
    }

    const fecha = this.convertirFecha(dto.fecha_programada);

    if (fecha.getTime() < Date.now()) {
      throw new BadRequestException('La fecha debe ser futura');
    }

    inspeccion.fecha_programada = fecha;
    inspeccion.estado = 'reprogramada';

    const guardada = await this.inspeccionRepository.save(inspeccion);

    await this.sistema.notificar(
      inspeccion.id_supervisor_asignado,
      'inspeccion_reprogramada',
      'Una inspección asignada a ti fue reprogramada.',
    );

    await this.sistema.notificar(
      inspeccion.id_trabajador,
      'inspeccion_reprogramada',
      'Tu inspección fue reprogramada.',
    );

    await this.sistema.auditar(
      idSupervisor,
      'inspeccion_reprogramada',
      'inspecciones',
      idInspeccion,
    );

    return this.formatearInspeccion(guardada);
  }

  // ===============================================================
  // AUXILIARES
  // ===============================================================
  // ===============================================================
  // PRESTADORES DESTACADOS DEL MES
  // ===============================================================

  // Los 3 prestadores con más servicios completados (trabajos en estado 'terminado')
  // durante un mes. mes: 'YYYY-MM'; si no se envía, se usa el mes actual.
  async obtenerDestacados(mes?: string) {
    const hoy = new Date();
    const mesActual = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
    const mesConsultado = mes ?? mesActual;

    // Un mes futuro todavía no puede tener servicios completados.
    // 'YYYY-MM' tiene ancho fijo, por eso se puede comparar como texto.
    if (mesConsultado > mesActual) {
      throw new BadRequestException('No se puede consultar un mes futuro');
    }

    // Cuenta por prestador los trabajos terminados cuya fecha de cierre cae dentro del mes
    // (desde el día 1 inclusive hasta el día 1 del mes siguiente, sin incluirlo).
    // Solo participan prestadores aprobados y con cuenta activa (no suspendidos).
    // Desempate: mejor calificación, luego más calificaciones y, por último, el id.
    const filas: any[] = await this.dataSource.query(
      `SELECT p.id_usuario, u.nombres, u.apellidos, p.foto_perfil,
              COUNT(*)::int AS servicios_completados,
              p.calificacion_promedio::float AS calificacion_promedio,
              p.total_calificaciones
         FROM trabajos t
         JOIN perfiles_trabajador p ON p.id_usuario = t.id_trabajador
         JOIN usuarios u ON u.id_usuario = p.id_usuario
        WHERE t.estado = 'terminado'
          AND t.fecha_cierre >= $1::date
          AND t.fecha_cierre <  $1::date + INTERVAL '1 month'
          AND p.estado_verificacion = 'aprobado'
          AND u.estado = 'activa'
        GROUP BY p.id_usuario, u.nombres, u.apellidos, p.foto_perfil,
                 p.calificacion_promedio, p.total_calificaciones
        ORDER BY servicios_completados DESC,
                 p.calificacion_promedio DESC,
                 p.total_calificaciones DESC,
                 p.id_usuario ASC
        LIMIT 3`,
      [`${mesConsultado}-01`],
    );

    // Servicios que ofrece cada uno (para mostrarlos en la tarjeta)
    const ids = filas.map((f) => f.id_usuario);
    const categorias: any[] =
      ids.length === 0
        ? []
        : await this.dataSource.query(
            `SELECT tc.id_trabajador, c.nombre
               FROM trabajador_categorias tc
               JOIN categorias_servicio c ON c.id_categoria = tc.id_categoria
              WHERE tc.id_trabajador = ANY($1)
              ORDER BY c.nombre`,
            [ids],
          );

    const prestadores = filas.map((f, i) => ({
      posicion: i + 1,
      ...f,
      categorias: categorias.filter((c) => c.id_trabajador === f.id_usuario).map((c) => c.nombre),
    }));

    // Caso alternativo: ningún servicio completado en ese mes
    return {
      mes: mesConsultado,
      prestadores,
      ...(prestadores.length === 0 ? { mensaje: 'Aún no hay servicios completados en este mes.' } : {}),
    };
  }

  
  private async buscarPerfil(id: number) {
    const perfil = await this.perfilRepository.findOne({
      where: { id_usuario: id },
    });

    if (!perfil) {
      throw new NotFoundException(
        'Primero crea tu perfil de trabajador',
      );
    }

    return perfil;
  }

  private async buscarInspeccion(id: number) {
    const inspeccion = await this.inspeccionRepository.findOne({
      where: { id_inspeccion: id },
    });

    if (!inspeccion) {
      throw new NotFoundException('Inspección no encontrada');
    }

    return inspeccion;
  }

  private async rolesDe(idUsuario: number): Promise<string[]> {
    const filas: { nombre: string }[] = await this.dataSource.query(
      `SELECT r.nombre
         FROM usuario_roles ur
         JOIN roles r ON r.id_rol = ur.id_rol
        WHERE ur.id_usuario = $1`,
      [idUsuario],
    );

    return filas.map((f) => f.nombre);
  }

  private async cargarRelaciones(idTrabajador: number) {
    const categorias: any[] = await this.dataSource.query(
      `SELECT tc.id_categoria, c.nombre,
              tc.precio_estimado::float AS precio_estimado
         FROM trabajador_categorias tc
         JOIN categorias_servicio c ON c.id_categoria = tc.id_categoria
        WHERE tc.id_trabajador = $1
        ORDER BY c.nombre`,
      [idTrabajador],
    );

    const zonas: any[] = await this.dataSource.query(
      `SELECT tz.id_zona, z.nombre
         FROM trabajador_zonas tz
         JOIN zonas z ON z.id_zona = tz.id_zona
        WHERE tz.id_trabajador = $1
        ORDER BY z.nombre`,
      [idTrabajador],
    );

    return { categorias, zonas };
  }

  private validarHorario(dia: number, inicio: string, fin: string) {
    if (!Number.isInteger(dia) || dia < 1 || dia > 7) {
      throw new BadRequestException(
        'dia_semana debe estar entre 1 (lunes) y 7 (domingo)',
      );
    }

    if (!REGEX_HORA.test(inicio) || !REGEX_HORA.test(fin)) {
      throw new BadRequestException(
        'Las horas deben tener formato HH:MM',
      );
    }

    if (fin <= inicio) {
      throw new BadRequestException(
        'hora_fin debe ser mayor que hora_inicio',
      );
    }
  }

  private async verificarTraslape(
    idTrabajador: number,
    dia: number,
    inicio: string,
    fin: string,
    excluirId?: number,
  ) {
    const bloques = await this.disponibilidadRepository.find({
      where: {
        id_trabajador: idTrabajador,
        dia_semana: dia,
      },
    });

    const hayTraslape = bloques.some(
      (b) =>
        b.id_disponibilidad !== excluirId &&
        inicio < b.hora_fin.substring(0, 5) &&
        fin > b.hora_inicio.substring(0, 5),
    );

    if (hayTraslape) {
      throw new ConflictException(
        'El horario se traslapa con otro bloque del mismo día',
      );
    }
  }

  private convertirFecha(valor: string) {
    const fecha = new Date(valor);

    if (isNaN(fecha.getTime())) {
      throw new BadRequestException(
        'La fecha no tiene un formato válido',
      );
    }

    return fecha;
  }

  private formatearPerfil(perfil: PerfilTrabajador) {
    return {
      ...perfil,
      calificacion_promedio: Number(perfil.calificacion_promedio),
    };
  }

  private formatearInspeccion(i: Inspeccion) {
    return {
      ...i,
      costo_transporte:
        i.costo_transporte === null || i.costo_transporte === undefined
          ? null
          : Number(i.costo_transporte),
    };
  }

  private lanzarSiClaveForanea(
    error: unknown,
    mensaje: string,
  ): never {
    if ((error as { code?: string }).code === '23503') {
      throw new BadRequestException(mensaje);
    }

    throw error;
  }
}