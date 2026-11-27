CREATE DATABASE IF NOT EXISTS hotel_descanso_angular
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE hotel_descanso_angular;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(30) NOT NULL DEFAULT 'recepcionista',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rooms (
  id INT AUTO_INCREMENT PRIMARY KEY,
  number VARCHAR(16) NOT NULL UNIQUE,
  type VARCHAR(40) NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'Disponible',
  available TINYINT(1) NOT NULL DEFAULT 1,
  description TEXT NOT NULL,
  amenities TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS guests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  paternal VARCHAR(80) NOT NULL,
  maternal VARCHAR(80) NOT NULL,
  dni VARCHAR(12) NOT NULL UNIQUE,
  phone VARCHAR(20) NOT NULL,
  email VARCHAR(120) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'Activo',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reservations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  guest_id INT NULL,
  room_id INT NULL,
  guest VARCHAR(180) NOT NULL,
  room VARCHAR(16) NOT NULL,
  type VARCHAR(40) NOT NULL,
  entry_date DATE NOT NULL,
  exit_date DATE NOT NULL,
  nights INT NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  total DECIMAL(10, 2) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'Confirmada',
  observations TEXT NOT NULL,
  cancel_reason VARCHAR(200) NOT NULL DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_reservations_status (status),
  INDEX idx_reservations_guest (guest),
  INDEX idx_reservations_room (room),
  CONSTRAINT fk_reservations_guest FOREIGN KEY (guest_id) REFERENCES guests(id) ON DELETE SET NULL,
  CONSTRAINT fk_reservations_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL
) ENGINE=InnoDB;

