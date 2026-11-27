import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import 'dotenv/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DB_CONFIG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'hotel_descanso_angular',
  dateStrings: true,
};

export const SEED_ROOMS = [
  {
    number: '101',
    type: 'Simple',
    price: 120,
    status: 'Disponible',
    available: true,
    description: 'Habitación cómoda con cama individual, escritorio de trabajo y baño privado.',
    amenities: ['WiFi', 'Desayuno', 'TV'],
  },
  {
    number: '202',
    type: 'Doble',
    price: 190,
    status: 'Ocupada',
    available: false,
    description: 'Amplia habitación con cama doble, vista exterior a San Isidro y minibar.',
    amenities: ['WiFi', 'Desayuno', 'Minibar'],
  },
  {
    number: '305',
    type: 'Pet-friendly',
    price: 230,
    status: 'Disponible',
    available: true,
    description: 'Espacio diseñado para disfrutar la estadía junto a tu mascota con kit de bienvenida.',
    amenities: ['WiFi', 'Desayuno', 'Kit para mascota'],
  },
];

export const SEED_GUESTS = [
  { name: 'María', paternal: 'Gutiérrez', maternal: 'López', dni: '72451238', phone: '987654321', email: 'maria@correo.com', status: 'Activo' },
  { name: 'Jorge', paternal: 'Ramírez', maternal: 'Soto', dni: '45127896', phone: '956123789', email: 'jorge@correo.com', status: 'Hospedado' },
  { name: 'Lucía', paternal: 'Torres', maternal: 'Vega', dni: '70894561', phone: '965478123', email: 'lucia@correo.com', status: 'Activo' },
];

export const SEED_RESERVATIONS = [
  { guest: 'María Gutiérrez', room: '101', type: 'Simple', entry: '2026-09-05', exit: '2026-09-08', nights: 3, price: 120, total: 360, status: 'Confirmada', observations: 'Llegada a las 14:00', cancelReason: '' },
  { guest: 'Jorge Ramírez', room: '202', type: 'Doble', entry: '2026-09-12', exit: '2026-09-14', nights: 2, price: 190, total: 380, status: 'Pendiente', observations: 'Solicita almohada adicional', cancelReason: '' },
  { guest: 'Lucía Torres', room: '305', type: 'Pet-friendly', entry: '2026-08-20', exit: '2026-08-24', nights: 4, price: 230, total: 920, status: 'Anulada', observations: 'Viaja con mascota pequeña', cancelReason: 'Solicitud del huésped' },
];

let pool;

export function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      ...DB_CONFIG,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    });
  }
  return pool;
}

export async function initDatabase() {
  const bootstrap = await mysql.createConnection({
    host: DB_CONFIG.host,
    port: DB_CONFIG.port,
    user: DB_CONFIG.user,
    password: DB_CONFIG.password,
    multipleStatements: true,
  });

  const schemaSql = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8');
  await bootstrap.query(schemaSql);
  await bootstrap.end();

  const db = getPool();

  const [[userCount]] = await db.query('SELECT COUNT(*) AS count FROM users');
  if (userCount.count === 0) {
    const hash = await bcrypt.hash('admin123', 10);
    await db.query('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)', ['admin', hash, 'recepcionista']);
  }

  const [[roomCount]] = await db.query('SELECT COUNT(*) AS count FROM rooms');
  if (roomCount.count === 0) {
    await resetSeedData();
  }
}

export async function resetSeedData() {
  const db = getPool();
  await db.query('SET FOREIGN_KEY_CHECKS = 0');
  await db.query('TRUNCATE TABLE reservations');
  await db.query('TRUNCATE TABLE guests');
  await db.query('TRUNCATE TABLE rooms');
  await db.query('SET FOREIGN_KEY_CHECKS = 1');

  const roomIds = new Map();
  for (const room of SEED_ROOMS) {
    const [res] = await db.query(
      'INSERT INTO rooms (number, type, price, status, available, description, amenities) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [room.number, room.type, room.price, room.status, room.available ? 1 : 0, room.description, JSON.stringify(room.amenities)]
    );
    roomIds.set(room.number, res.insertId);
  }

  const guestIds = new Map();
  for (const g of SEED_GUESTS) {
    const [res] = await db.query(
      'INSERT INTO guests (name, paternal, maternal, dni, phone, email, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [g.name, g.paternal, g.maternal, g.dni, g.phone, g.email, g.status]
    );
    guestIds.set(`${g.name} ${g.paternal}`, res.insertId);
  }

  for (const r of SEED_RESERVATIONS) {
    await db.query(
      `INSERT INTO reservations
       (guest_id, room_id, guest, room, type, entry_date, exit_date, nights, price, total, status, observations, cancel_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        guestIds.get(r.guest) || null,
        roomIds.get(r.room) || null,
        r.guest,
        r.room,
        r.type,
        r.entry,
        r.exit,
        r.nights,
        r.price,
        r.total,
        r.status,
        r.observations || '',
        r.cancelReason || '',
      ]
    );
  }
}

export async function seedVolume(count = 100) {
  const total = Math.max(3, Math.min(2000, Number(count) || 100));
  await resetSeedData();
  if (total <= 3) return { seeded: 3 };

  const db = getPool();
  const extra = total - 3;
  const firstNames = ['Carlos', 'Ana', 'Luis', 'Sofía', 'Diego', 'Valeria', 'Mateo', 'Camila', 'Andrés', 'Paula'];
  const lastNames = ['Mendoza', 'Castillo', 'Paredes', 'Quispe', 'Rojas', 'Flores', 'Vargas', 'Salazar', 'Chávez', 'Morales'];
  const statuses = ['Confirmada', 'Pendiente', 'Anulada'];
  const roomTypes = [
    { number: '101', type: 'Simple', price: 120, id: 1 },
    { number: '202', type: 'Doble', price: 190, id: 2 },
    { number: '305', type: 'Pet-friendly', price: 230, id: 3 },
  ];

  const guestValues = [];
  for (let i = 0; i < extra; i++) {
    const fn = firstNames[i % firstNames.length];
    const ln1 = lastNames[Math.floor(i / 10) % lastNames.length];
    const ln2 = lastNames[(i + 3) % lastNames.length];
    const dni = String(40000000 + i + 10);
    const phone = String(900000000 + i + 10);
    const email = `huesped${i + 4}@hoteldescanso.pe`;
    const status = i % 3 === 0 ? 'Hospedado' : 'Activo';
    guestValues.push([fn, ln1, ln2, dni, phone, email, status]);
  }
  await db.query(
    'INSERT INTO guests (name, paternal, maternal, dni, phone, email, status) VALUES ?',
    [guestValues]
  );

  const resValues = [];
  for (let i = 0; i < extra; i++) {
    const fn = firstNames[i % firstNames.length];
    const ln1 = lastNames[Math.floor(i / 10) % lastNames.length];
    const rm = roomTypes[i % roomTypes.length];
    const day = (i % 20) + 1;
    const nights = (i % 5) + 1;
    const entry = `2026-10-${String(day).padStart(2, '0')}`;
    const exit = `2026-10-${String(day + nights).padStart(2, '0')}`;
    const st = statuses[i % statuses.length];
    resValues.push([
      i + 4,
      rm.id,
      `${fn} ${ln1}`,
      rm.number,
      rm.type,
      entry,
      exit,
      nights,
      rm.price,
      nights * rm.price,
      st,
      `Reserva de prueba #${i + 4}`,
      st === 'Anulada' ? 'Solicitud del huésped' : '',
    ]);
  }
  await db.query(
    `INSERT INTO reservations
     (guest_id, room_id, guest, room, type, entry_date, exit_date, nights, price, total, status, observations, cancel_reason)
     VALUES ?`,
    [resValues]
  );

  return { seeded: total };
}

