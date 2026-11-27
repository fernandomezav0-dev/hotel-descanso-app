import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import 'dotenv/config';
import { getPool, initDatabase, resetSeedData, seedVolume } from './db.js';

const app = express();
const PORT = Number(process.env.PORT || 3002);

app.use(cors());
app.use(express.json());

function mapRoom(row) {
  let amenities = [];
  try {
    amenities = typeof row.amenities === 'string' ? JSON.parse(row.amenities) : (row.amenities || []);
  } catch {
    amenities = [];
  }
  return {
    id: row.id,
    number: row.number,
    type: row.type,
    price: Number(row.price),
    status: row.status,
    available: Boolean(row.available),
    description: row.description || '',
    amenities,
  };
}

function mapReservation(row) {
  return {
    id: row.id,
    guestId: row.guest_id,
    roomId: row.room_id,
    guest: row.guest,
    room: row.room,
    type: row.type,
    entry: String(row.entry_date).slice(0, 10),
    exit: String(row.exit_date).slice(0, 10),
    nights: Number(row.nights),
    price: Number(row.price),
    total: Number(row.total),
    status: row.status,
    observations: row.observations || '',
    cancelReason: row.cancel_reason || '',
  };
}

function nightsBetween(entry, exit) {
  if (!entry || !exit) return 0;
  const start = new Date(`${entry}T00:00:00Z`).getTime();
  const end = new Date(`${exit}T00:00:00Z`).getTime();
  return Math.max(0, Math.round((end - start) / 86400000));
}

// Health check
app.get('/api/health', async (_req, res) => {
  try {
    const db = getPool();
    const [[ver]] = await db.query('SELECT VERSION() AS version');
    const [[rooms]] = await db.query('SELECT COUNT(*) AS count FROM rooms');
    const [[guests]] = await db.query('SELECT COUNT(*) AS count FROM guests');
    const [[reservations]] = await db.query('SELECT COUNT(*) AS count FROM reservations');
    res.json({
      status: 'ok',
      engine: 'MySQL 8.4',
      database: process.env.DB_NAME || 'unknown',
      version: ver.version,
      counts: {
        rooms: rooms.count,
        guests: guests.count,
        reservations: reservations.count,
      },
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Auth
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username = '', password = '' } = req.body || {};
    const db = getPool();
    const [rows] = await db.query('SELECT id, username, password_hash, role FROM users WHERE username = ? LIMIT 1', [username.trim()]);
    if (!rows.length) {
      return res.status(401).json({ message: 'Usuario o contraseña incorrectos.' });
    }
    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ message: 'Usuario o contraseña incorrectos.' });
    }
    const token = crypto.randomBytes(24).toString('hex');
    res.json({
      authenticated: true,
      token,
      user: { id: user.id, username: user.username, role: user.role },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- HABITACIONES ---
app.get('/api/habitaciones', async (_req, res) => {
  try {
    const db = getPool();
    const [rows] = await db.query('SELECT * FROM rooms ORDER BY id ASC');
    res.json(rows.map(mapRoom));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/habitaciones', async (req, res) => {
  try {
    const { number, type, price, status = 'Disponible', description = '', amenities = [] } = req.body || {};
    const num = String(number || '').trim();
    if (!num || !type || Number(price) <= 0) {
      return res.status(400).json({ message: 'Número, tipo y precio válido son obligatorios.' });
    }
    const db = getPool();
    const available = status === 'Disponible' ? 1 : 0;
    const [result] = await db.query(
      'INSERT INTO rooms (number, type, price, status, available, description, amenities) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [num, type, Number(price), status, available, String(description || ''), JSON.stringify(Array.isArray(amenities) ? amenities : [])]
    );
    const [rows] = await db.query('SELECT * FROM rooms WHERE id = ?', [result.insertId]);
    res.status(201).json({ data: mapRoom(rows[0]), message: 'Habitación registrada correctamente.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Ya existe una habitación con ese número.' });
    }
    res.status(500).json({ message: err.message });
  }
});

app.put('/api/habitaciones/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { number, type, price, status = 'Disponible', description = '', amenities = [] } = req.body || {};
    const num = String(number || '').trim();
    if (!num || !type || Number(price) <= 0) {
      return res.status(400).json({ message: 'Número, tipo y precio válido son obligatorios.' });
    }
    const db = getPool();
    const available = status === 'Disponible' ? 1 : 0;
    await db.query(
      'UPDATE rooms SET number = ?, type = ?, price = ?, status = ?, available = ?, description = ?, amenities = ? WHERE id = ?',
      [num, type, Number(price), status, available, String(description || ''), JSON.stringify(Array.isArray(amenities) ? amenities : []), id]
    );
    const [rows] = await db.query('SELECT * FROM rooms WHERE id = ?', [id]);
    if (!rows.length) return res.status(404).json({ message: 'Habitación no encontrada.' });
    res.json({ data: mapRoom(rows[0]), message: 'Habitación actualizada correctamente.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Ya existe una habitación con ese número.' });
    }
    res.status(500).json({ message: err.message });
  }
});

app.delete('/api/habitaciones/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const db = getPool();
    const [active] = await db.query(
      "SELECT id FROM reservations WHERE room_id = ? AND status IN ('Confirmada', 'Pendiente') LIMIT 1",
      [id]
    );
    if (active.length) {
      return res.status(409).json({ message: 'No se puede eliminar: la habitación tiene reservas activas.' });
    }
    await db.query('DELETE FROM rooms WHERE id = ?', [id]);
    res.json({ message: 'Habitación eliminada correctamente.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- HU�0SPEDES ---
app.get('/api/huespedes', async (_req, res) => {
  try {
    const db = getPool();
    const [rows] = await db.query('SELECT id, name, paternal, maternal, dni, phone, email, status FROM guests ORDER BY id ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/huespedes', async (req, res) => {
  try {
    const { name, paternal, maternal, dni, phone, email, status = 'Activo' } = req.body || {};
    if (!name || String(name).trim().length < 3 || !/^\d{8}$/.test(String(dni || '')) || !/^\d{9}$/.test(String(phone || ''))) {
      return res.status(400).json({ message: 'Verifica nombres (mín. 3 letras), DNI (8 dígitos) y teléfono (9 dígitos).' });
    }
    const db = getPool();
    const [result] = await db.query(
      'INSERT INTO guests (name, paternal, maternal, dni, phone, email, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [name.trim(), String(paternal || '').trim(), String(maternal || '').trim(), dni, phone, String(email || '').trim(), status]
    );
    const [rows] = await db.query('SELECT id, name, paternal, maternal, dni, phone, email, status FROM guests WHERE id = ?', [result.insertId]);
    res.status(201).json({ data: rows[0], message: 'Huésped registrado correctamente.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Ya existe un huésped registrado con ese DNI.' });
    }
    res.status(500).json({ message: err.message });
  }
});

app.put('/api/huespedes/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, paternal, maternal, dni, phone, email, status = 'Activo' } = req.body || {};
    if (!name || String(name).trim().length < 3 || !/^\d{8}$/.test(String(dni || '')) || !/^\d{9}$/.test(String(phone || ''))) {
      return res.status(400).json({ message: 'Verifica nombres, DNI (8 dígitos) y teléfono (9 dígitos).' });
    }
    const db = getPool();
    await db.query(
      'UPDATE guests SET name = ?, paternal = ?, maternal = ?, dni = ?, phone = ?, email = ?, status = ? WHERE id = ?',
      [name.trim(), String(paternal || '').trim(), String(maternal || '').trim(), dni, phone, String(email || '').trim(), status, id]
    );
    const [rows] = await db.query('SELECT id, name, paternal, maternal, dni, phone, email, status FROM guests WHERE id = ?', [id]);
    if (!rows.length) return res.status(404).json({ message: 'Huésped no encontrado.' });
    res.json({ data: rows[0], message: 'Los datos del huésped se actualizaron correctamente.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Ya existe otro huésped con ese DNI.' });
    }
    res.status(500).json({ message: err.message });
  }
});

app.delete('/api/huespedes/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const db = getPool();
    const [active] = await db.query(
      "SELECT id FROM reservations WHERE guest_id = ? AND status IN ('Confirmada', 'Pendiente') LIMIT 1",
      [id]
    );
    if (active.length) {
      return res.status(409).json({ message: 'No se puede eliminar: el huésped tiene reservas activas.' });
    }
    await db.query('DELETE FROM guests WHERE id = ?', [id]);
    res.json({ message: 'Huésped eliminado correctamente.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- RESERVAS ---
app.get('/api/reservas', async (_req, res) => {
  try {
    const db = getPool();
    const [rows] = await db.query('SELECT * FROM reservations ORDER BY id ASC');
    res.json(rows.map(mapReservation));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/reservas', async (req, res) => {
  try {
    const { guest, roomId, room, type, entry, exit, price, status = 'Confirmada', observations = '' } = req.body || {};
    const nights = nightsBetween(entry, exit);
    if (!guest || nights < 1) {
      return res.status(400).json({ message: 'Completa huésped, habitación y fechas válidas (salida posterior a entrada).' });
    }
    const db = getPool();
    let roomRow = null;
    if (roomId) {
      const [rRows] = await db.query('SELECT * FROM rooms WHERE id = ?', [Number(roomId)]);
      roomRow = rRows[0] || null;
    } else if (room) {
      const [rRows] = await db.query('SELECT * FROM rooms WHERE number = ?', [String(room)]);
      roomRow = rRows[0] || null;
    }
    const finalRoom = roomRow ? roomRow.number : String(room || '');
    const finalType = roomRow ? roomRow.type : String(type || 'Simple');
    const finalPrice = roomRow ? Number(roomRow.price) : Number(price || 0);
    const total = nights * finalPrice;

    const [gRows] = await db.query("SELECT id FROM guests WHERE CONCAT(name, ' ', paternal) = ? LIMIT 1", [guest]);
    const guestId = gRows[0]?.id || null;

    const [result] = await db.query(
      `INSERT INTO reservations
       (guest_id, room_id, guest, room, type, entry_date, exit_date, nights, price, total, status, observations, cancel_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '')`,
      [guestId, roomRow?.id || null, guest, finalRoom, finalType, entry, exit, nights, finalPrice, total, status, String(observations || '')]
    );
    const [rows] = await db.query('SELECT * FROM reservations WHERE id = ?', [result.insertId]);
    res.status(201).json({ data: mapReservation(rows[0]), message: 'Reserva registrada correctamente.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.put('/api/reservas/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { guest, roomId, room, type, entry, exit, price, status = 'Confirmada', observations = '' } = req.body || {};
    const nights = nightsBetween(entry, exit);
    if (!guest || nights < 1) {
      return res.status(400).json({ message: 'Completa huésped, habitación y fechas válidas.' });
    }
    const db = getPool();
    let roomRow = null;
    if (roomId) {
      const [rRows] = await db.query('SELECT * FROM rooms WHERE id = ?', [Number(roomId)]);
      roomRow = rRows[0] || null;
    } else if (room) {
      const [rRows] = await db.query('SELECT * FROM rooms WHERE number = ?', [String(room)]);
      roomRow = rRows[0] || null;
    }
    const finalRoom = roomRow ? roomRow.number : String(room || '');
    const finalType = roomRow ? roomRow.type : String(type || 'Simple');
    const finalPrice = roomRow ? Number(roomRow.price) : Number(price || 0);
    const total = nights * finalPrice;

    const [gRows] = await db.query("SELECT id FROM guests WHERE CONCAT(name, ' ', paternal) = ? LIMIT 1", [guest]);
    const guestId = gRows[0]?.id || null;

    await db.query(
      `UPDATE reservations
       SET guest_id = ?, room_id = ?, guest = ?, room = ?, type = ?, entry_date = ?, exit_date = ?,
           nights = ?, price = ?, total = ?, status = ?, observations = ?
       WHERE id = ?`,
      [guestId, roomRow?.id || null, guest, finalRoom, finalType, entry, exit, nights, finalPrice, total, status, String(observations || ''), id]
    );
    const [rows] = await db.query('SELECT * FROM reservations WHERE id = ?', [id]);
    if (!rows.length) return res.status(404).json({ message: 'Reserva no encontrada.' });
    res.json({ data: mapReservation(rows[0]), message: 'Reserva actualizada correctamente.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.patch('/api/reservas/:id/anular', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { reason = '' } = req.body || {};
    const db = getPool();
    await db.query("UPDATE reservations SET status = 'Anulada', cancel_reason = ? WHERE id = ?", [String(reason || ''), id]);
    const [rows] = await db.query('SELECT * FROM reservations WHERE id = ?', [id]);
    if (!rows.length) return res.status(404).json({ message: 'Reserva no encontrada.' });
    res.json({ data: mapReservation(rows[0]), message: 'La reserva fue anulada.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.delete('/api/reservas/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const db = getPool();
    await db.query('DELETE FROM reservations WHERE id = ?', [id]);
    res.json({ message: 'Reserva eliminada correctamente.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- BENCHMARK SEEDING (APF2 volume experiments) ---
app.post('/api/benchmark/seed', async (req, res) => {
  try {
    const count = Number(req.body?.count ?? req.query?.count ?? 100);
    const result = await seedVolume(count);
    res.json({ message: `Base de datos cargada con ${result.seeded} registros.`, ...result });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/benchmark/reset', async (_req, res) => {
  try {
    await resetSeedData();
    res.json({ message: 'Base de datos restablecida a los datos iniciales.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

initDatabase()
  .then(() => {
    app.listen(PORT, '127.0.0.1', () => {
      console.log(`Hotel Descanso Angular API escuchando en http://127.0.0.1:${PORT} (MySQL 8.4 conectado - BD: ${process.env.DB_NAME || 'hotel_descanso_angular'})`);
    });
  })
  .catch((err) => {
    console.error('Error al inicializar la base de datos:', err.message);
    process.exit(1);
  });

