-- Datos de prueba para "Prestadores destacados del mes".
-- Crea 5 prestadores con servicios completados en el MES ACTUAL:
--   Beatriz Beltrán   5 servicios, calificación 4.80  -> 1.er lugar
--   Daniela Duarte    4 servicios, calificación 4.90  -> 2.º lugar (empata con Carlos y gana por calificación)
--   Carlos Cortez     4 servicios, calificación 4.60  -> 3.er lugar
--   Esteban Egüez     2 servicios, calificación 4.00  -> queda fuera (cuarto)
--   Fabián Flores     7 servicios, pero su cuenta está SUSPENDIDA -> no participa
-- Es seguro ejecutarlo más de una vez. Contraseña de los usuarios creados: Demo2026!

DO $seed$
DECLARE
  v_cliente integer;
  v_supervisor integer;
  v_rol_trabajador integer;
  v_zona integer;
  v_cat_plomeria integer;
  v_cat_electricidad integer;
  v_prestador record;
  v_id_usuario integer;
  v_id_categoria integer;
  v_id_solicitud integer;
  v_id_oferta integer;
  v_cierre timestamp;
  i integer;
BEGIN
  SELECT id_usuario INTO STRICT v_cliente FROM usuarios WHERE correo = 'demo.cliente@arreglalo.test';
  SELECT id_usuario INTO STRICT v_supervisor FROM usuarios WHERE correo = 'demo.supervisor@arreglalo.test';
  SELECT id_rol INTO STRICT v_rol_trabajador FROM roles WHERE nombre = 'trabajador';
  SELECT id_zona INTO STRICT v_zona FROM zonas WHERE nombre = 'Centro';
  SELECT id_categoria INTO STRICT v_cat_plomeria FROM categorias_servicio WHERE nombre = 'Plomería';
  SELECT id_categoria INTO STRICT v_cat_electricidad FROM categorias_servicio WHERE nombre = 'Electricidad';

  FOR v_prestador IN
    SELECT * FROM (VALUES
      ('Beatriz', 'Beltrán', 'dest.beatriz@arreglalo.test', '70010001', 'DEST-001', 5, 4.80::numeric, 'activa',     'Plomería'),
      ('Daniela', 'Duarte',  'dest.daniela@arreglalo.test', '70010002', 'DEST-002', 4, 4.90::numeric, 'activa',     'Electricidad'),
      ('Carlos',  'Cortez',  'dest.carlos@arreglalo.test',  '70010003', 'DEST-003', 4, 4.60::numeric, 'activa',     'Plomería'),
      ('Esteban', 'Egüez',   'dest.esteban@arreglalo.test', '70010004', 'DEST-004', 2, 4.00::numeric, 'activa',     'Electricidad'),
      ('Fabián',  'Flores',  'dest.fabian@arreglalo.test',  '70010005', 'DEST-005', 7, 4.70::numeric, 'suspendida', 'Plomería')
    ) AS x(nombres, apellidos, correo, telefono, carnet, cantidad, calificacion, estado_cuenta, categoria)
  LOOP
    -- Si el prestador ya existe, se omite (así el script se puede repetir)
    CONTINUE WHEN EXISTS (SELECT 1 FROM usuarios WHERE correo = v_prestador.correo);

    INSERT INTO usuarios (nombres, apellidos, correo, contrasena_hash, telefono, estado)
    VALUES (v_prestador.nombres, v_prestador.apellidos, v_prestador.correo,
            public.crypt('Demo2026!', public.gen_salt('bf', 10)), v_prestador.telefono,
            v_prestador.estado_cuenta)
    RETURNING id_usuario INTO v_id_usuario;

    INSERT INTO usuario_roles (id_usuario, id_rol) VALUES (v_id_usuario, v_rol_trabajador);

    INSERT INTO perfiles_trabajador
      (id_usuario, carnet_identidad, descripcion, anios_experiencia, estado_verificacion,
       calificacion_promedio, total_calificaciones, id_supervisor_revisor, fecha_decision)
    VALUES (v_id_usuario, v_prestador.carnet, 'Prestador de prueba para destacados del mes.', 3,
            'aprobado', v_prestador.calificacion, v_prestador.cantidad, v_supervisor, CURRENT_TIMESTAMP);

    v_id_categoria := CASE v_prestador.categoria WHEN 'Plomería' THEN v_cat_plomeria ELSE v_cat_electricidad END;

    INSERT INTO trabajador_categorias (id_trabajador, id_categoria, precio_estimado)
    VALUES (v_id_usuario, v_id_categoria, 200);

    INSERT INTO trabajador_zonas (id_trabajador, id_zona) VALUES (v_id_usuario, v_zona);

    -- Un servicio completado por cada vuelta: solicitud -> oferta aceptada -> trabajo terminado
    FOR i IN 1..v_prestador.cantidad LOOP
      -- Todos cierran dentro del mes actual (primeras horas del mes, una cada 3 horas)
      v_cierre := date_trunc('month', CURRENT_TIMESTAMP) + (i * INTERVAL '3 hours');

                 INSERT INTO solicitudes_servicio
        (id_cliente, id_categoria, id_zona, descripcion, es_urgente, motivo_urgencia,
         direccion_exacta, fecha_deseada, presupuesto_aproximado, estado, fecha_vencimiento)
      VALUES (v_cliente, v_id_categoria, v_zona,
              'DESTACADOS: servicio ' || i || ' de ' || v_prestador.correo,
              false, NULL, 'Av. Demo 123, zona Centro',
              v_cierre - INTERVAL '2 days', 200, 'contratada',
              v_cierre + INTERVAL '30 days')
      RETURNING id_solicitud INTO v_id_solicitud;

      INSERT INTO ofertas (id_solicitud, id_trabajador, precio_estimado, comentario, estado, fecha_envio)
      VALUES (v_id_solicitud, v_id_usuario, 200, 'Oferta aceptada de demostración.', 'aceptada',
              v_cierre - INTERVAL '2 days')
      RETURNING id_oferta INTO v_id_oferta;

                  INSERT INTO trabajos
        (id_oferta, id_solicitud, id_cliente, id_trabajador, precio_base, recargo_urgencia,
         precio_final, metodo_pago, fecha_inicio_prog, fecha_fin_prog, estado, fecha_cierre)
      VALUES (v_id_oferta, v_id_solicitud, v_cliente, v_id_usuario, 200, 0, 200,
              'plataforma', v_cierre - INTERVAL '2 hours', v_cierre - INTERVAL '1 hour',
              'terminado', v_cierre);
    END LOOP;
  END LOOP;
END
$seed$;