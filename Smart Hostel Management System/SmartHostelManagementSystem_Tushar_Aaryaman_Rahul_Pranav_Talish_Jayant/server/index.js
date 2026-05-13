'use strict';

const express = require('express');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'hosteldb',
  waitForConnections: true,
  connectionLimit: 10,
};

let pool;
let USE_DB_TRIGGERS = false;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

const today = () => new Date().toISOString().split('T')[0];
const blank = value => value === undefined || value === '' ? null : value;
const ynum = year => (String(year || '').match(/\d+/) || [null])[0];

async function one(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows[0] || null;
}

async function all(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

async function run(sql, params = []) {
  const [result] = await pool.execute(sql, params);
  return result;
}

function handle(fn) {
  return async (req, res) => {
    try {
      const result = await fn(req, res);
      if (!res.headersSent && result !== undefined) res.json(result);
    } catch (err) {
      console.error('API Error:', err);
      res.status(400).json({ error: err.sqlMessage || err.message || 'Request failed' });
    }
  };
}

async function bootDatabase() {
  const server = await mysql.createConnection({
    host: DB_CONFIG.host,
    port: DB_CONFIG.port,
    user: DB_CONFIG.user,
    password: DB_CONFIG.password,
  });
  await server.query(`CREATE DATABASE IF NOT EXISTS \`${DB_CONFIG.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await server.end();
  pool = mysql.createPool(DB_CONFIG);
  await createSchema();
  const trigger = await one(
    `SELECT TRIGGER_NAME FROM INFORMATION_SCHEMA.TRIGGERS
     WHERE TRIGGER_SCHEMA=? AND EVENT_OBJECT_TABLE='ALLOTMENT'
     LIMIT 1`,
    [DB_CONFIG.database]
  );
  USE_DB_TRIGGERS = Boolean(trigger);
  await seedDatabase();
}

async function createSchema() {
  await run(`CREATE TABLE IF NOT EXISTS HOSTEL (
    hostel_id INT NOT NULL AUTO_INCREMENT,
    hostel_name VARCHAR(100) NOT NULL,
    cluster INT NOT NULL DEFAULT 1,
    block VARCHAR(5) NOT NULL,
    gender VARCHAR(10) NOT NULL DEFAULT 'Boys',
    hostel_type VARCHAR(20) NOT NULL DEFAULT 'standard',
    total_floors INT NOT NULL DEFAULT 6,
    warden_name VARCHAR(100),
    contact_number VARCHAR(15),
    PRIMARY KEY (hostel_id),
    UNIQUE KEY uq_hostel_block (block)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS ROOM (
    room_id INT NOT NULL AUTO_INCREMENT,
    hostel_id INT NOT NULL,
    floor_number INT NOT NULL DEFAULT 0,
    room_number VARCHAR(10) NOT NULL,
    room_type VARCHAR(20) NOT NULL DEFAULT 'Quad',
    capacity INT NOT NULL DEFAULT 1,
    current_occupancy INT NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'Available',
    is_medical TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (room_id),
    UNIQUE KEY uq_room_in_hostel (hostel_id, room_number),
    KEY idx_room_hostel_id (hostel_id),
    KEY idx_room_status (status),
    CONSTRAINT fk_room_hostel FOREIGN KEY (hostel_id) REFERENCES HOSTEL(hostel_id) ON DELETE CASCADE
  )`);

  await run(`CREATE TABLE IF NOT EXISTS ADMIN (
    admin_id INT NOT NULL AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    role VARCHAR(50),
    phone VARCHAR(15),
    email VARCHAR(100),
    PRIMARY KEY (admin_id),
    UNIQUE KEY uq_admin_email (email)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS STUDENT (
    student_id INT NOT NULL AUTO_INCREMENT,
    first_name VARCHAR(50) NOT NULL,
    last_name VARCHAR(50),
    gender VARCHAR(10) NOT NULL,
    program VARCHAR(10) NOT NULL DEFAULT 'UG',
    year VARCHAR(20) NOT NULL DEFAULT '1st Year',
    year_num INT,
    department VARCHAR(50),
    phone VARCHAR(15),
    email VARCHAR(100),
    roll_number VARCHAR(30),
    father_name VARCHAR(100),
    mother_name VARCHAR(100),
    address TEXT,
    blood_group VARCHAR(5),
    emergency_contact VARCHAR(15),
    PRIMARY KEY (student_id),
    UNIQUE KEY uq_student_email (email),
    UNIQUE KEY uq_student_roll_number (roll_number),
    KEY idx_student_program (program),
    KEY idx_student_year (year),
    KEY idx_student_gender (gender)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS ALLOTMENT (
    allotment_id INT NOT NULL AUTO_INCREMENT,
    student_id INT NOT NULL,
    room_id INT NOT NULL,
    hostel_id INT NOT NULL,
    allotment_date DATE NOT NULL,
    academic_year VARCHAR(10) NOT NULL DEFAULT '2025-26',
    status VARCHAR(20) NOT NULL DEFAULT 'Active',
    allotted_by VARCHAR(100),
    PRIMARY KEY (allotment_id),
    UNIQUE KEY uq_allotment_student (student_id),
    KEY idx_allot_room_id (room_id),
    KEY idx_allot_hostel_id (hostel_id),
    KEY idx_allot_status (status),
    CONSTRAINT fk_allot_student FOREIGN KEY (student_id) REFERENCES STUDENT(student_id),
    CONSTRAINT fk_allot_room FOREIGN KEY (room_id) REFERENCES ROOM(room_id),
    CONSTRAINT fk_allot_hostel FOREIGN KEY (hostel_id) REFERENCES HOSTEL(hostel_id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS STAFF (
    staff_id INT NOT NULL AUTO_INCREMENT,
    hostel_id INT,
    name VARCHAR(100) NOT NULL,
    role VARCHAR(50) NOT NULL,
    phone VARCHAR(15),
    email VARCHAR(100),
    PRIMARY KEY (staff_id),
    KEY idx_staff_hostel_id (hostel_id),
    CONSTRAINT fk_staff_hostel FOREIGN KEY (hostel_id) REFERENCES HOSTEL(hostel_id) ON DELETE SET NULL
  )`);

  await run(`CREATE TABLE IF NOT EXISTS STAFF_DUTY (
    duty_id INT NOT NULL AUTO_INCREMENT,
    staff_id INT NOT NULL,
    floor_number INT NOT NULL,
    shift VARCHAR(20),
    start_time TIME,
    end_time TIME,
    PRIMARY KEY (duty_id),
    KEY idx_duty_staff_id (staff_id),
    CONSTRAINT fk_duty_staff FOREIGN KEY (staff_id) REFERENCES STAFF(staff_id) ON DELETE CASCADE
  )`);

  await run(`CREATE TABLE IF NOT EXISTS COMPLAINT (
    complaint_id INT NOT NULL AUTO_INCREMENT,
    student_id INT NOT NULL,
    room_id INT,
    hostel_id INT,
    complaint_type VARCHAR(50) NOT NULL,
    description VARCHAR(255) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Pending',
    priority VARCHAR(20) NOT NULL DEFAULT 'Normal',
    date_raised DATE NOT NULL,
    date_resolved DATE,
    PRIMARY KEY (complaint_id),
    KEY idx_complaint_status (status),
    KEY idx_complaint_hostel (hostel_id),
    KEY idx_complaint_student (student_id),
    CONSTRAINT fk_complaint_student FOREIGN KEY (student_id) REFERENCES STUDENT(student_id),
    CONSTRAINT fk_complaint_room FOREIGN KEY (room_id) REFERENCES ROOM(room_id) ON DELETE SET NULL,
    CONSTRAINT fk_complaint_hostel FOREIGN KEY (hostel_id) REFERENCES HOSTEL(hostel_id) ON DELETE SET NULL
  )`);

  await run(`CREATE TABLE IF NOT EXISTS ANNOUNCEMENT (
    announcement_id INT NOT NULL AUTO_INCREMENT,
    admin_id INT,
    hostel_id INT,
    title VARCHAR(100) NOT NULL,
    message TEXT NOT NULL,
    category VARCHAR(50) DEFAULT 'General',
    priority VARCHAR(20) DEFAULT 'Normal',
    date_posted DATE NOT NULL,
    valid_until DATE,
    PRIMARY KEY (announcement_id),
    KEY idx_ann_hostel_id (hostel_id),
    CONSTRAINT fk_ann_admin FOREIGN KEY (admin_id) REFERENCES ADMIN(admin_id) ON DELETE SET NULL,
    CONSTRAINT fk_ann_hostel FOREIGN KEY (hostel_id) REFERENCES HOSTEL(hostel_id) ON DELETE SET NULL
  )`);

  await run(`CREATE TABLE IF NOT EXISTS USERS (
    user_id INT NOT NULL AUTO_INCREMENT,
    username VARCHAR(50) NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'student',
    student_id INT,
    admin_id INT,
    PRIMARY KEY (user_id),
    UNIQUE KEY uq_users_username (username),
    CONSTRAINT fk_users_student FOREIGN KEY (student_id) REFERENCES STUDENT(student_id) ON DELETE CASCADE,
    CONSTRAINT fk_users_admin FOREIGN KEY (admin_id) REFERENCES ADMIN(admin_id) ON DELETE CASCADE
  )`);

  await run(`CREATE OR REPLACE VIEW vw_student_room_details AS
    SELECT S.student_id, CONCAT(S.first_name, ' ', COALESCE(S.last_name, '')) AS student_name,
      S.roll_number, S.gender, S.program, S.year, S.department, S.phone, S.email, S.blood_group,
      A.allotment_id, A.allotment_date, A.academic_year, A.status AS allotment_status,
      R.room_id, R.room_number, R.room_type, R.floor_number,
      H.hostel_id, H.block AS hostel_block, H.hostel_name, H.cluster, H.warden_name,
      H.contact_number AS warden_contact
    FROM STUDENT S
    LEFT JOIN ALLOTMENT A ON S.student_id = A.student_id AND A.status = 'Active'
    LEFT JOIN ROOM R ON A.room_id = R.room_id
    LEFT JOIN HOSTEL H ON A.hostel_id = H.hostel_id`);

  await run(`CREATE OR REPLACE VIEW vw_hostel_occupancy_summary AS
    SELECT H.hostel_id, H.block, H.hostel_name, H.cluster, H.gender, H.hostel_type,
      H.warden_name, H.contact_number,
      COUNT(R.room_id) AS total_rooms,
      COALESCE(SUM(R.capacity),0) AS total_capacity,
      COALESCE(SUM(R.current_occupancy),0) AS total_occupied,
      COALESCE(SUM(R.capacity - R.current_occupancy),0) AS total_vacant,
      SUM(CASE WHEN R.status='Available' THEN 1 ELSE 0 END) AS available_rooms,
      SUM(CASE WHEN R.status='Full' THEN 1 ELSE 0 END) AS full_rooms,
      SUM(CASE WHEN R.is_medical=1 THEN 1 ELSE 0 END) AS medical_rooms,
      (SELECT COUNT(*) FROM ALLOTMENT A WHERE A.hostel_id=H.hostel_id AND A.status='Active') AS allotted_students,
      ROUND(COALESCE(SUM(R.current_occupancy) / NULLIF(SUM(R.capacity),0) * 100, 0), 1) AS occupancy_pct
    FROM HOSTEL H
    LEFT JOIN ROOM R ON R.hostel_id = H.hostel_id AND R.is_medical = 0
    GROUP BY H.hostel_id, H.block, H.hostel_name, H.cluster, H.gender, H.hostel_type, H.warden_name, H.contact_number`);
}

async function repairRooms() {
  await run(`UPDATE ROOM R SET current_occupancy = (
    SELECT COUNT(*) FROM ALLOTMENT A WHERE A.room_id = R.room_id AND A.status='Active'
  )`);
  await run("UPDATE ROOM SET status = CASE WHEN current_occupancy >= capacity THEN 'Full' ELSE 'Available' END");
}

async function seedDatabase() {
  const count = await one('SELECT COUNT(*) AS n FROM HOSTEL');
  if (count.n > 0) {
    await repairRooms();
    console.log('Loaded existing MySQL database:', DB_CONFIG.database);
    return;
  }

  await run('INSERT INTO ADMIN(name,role,phone,email) VALUES(?,?,?,?)', [
    'Prof. A. Mehta', 'Chief Warden', '9000000001', 'warden@university.ac.in',
  ]);
  await run('INSERT INTO USERS(username,password,role,admin_id) VALUES(?,?,?,?)', [
    'admin', bcrypt.hashSync('admin123', 10), 'admin', 1,
  ]);

  const hostels = [
    ['Cluster 1A Boys Hostel', 1, '1A', 'Boys', 'standard', 'Dr. Rajesh Kumar', '+91-9876543210'],
    ['Cluster 1B Girls Hostel', 1, '1B', 'Girls', 'standard', 'Dr. Priya Sharma', '+91-9876543211'],
    ['Cluster 2A Boys Hostel', 2, '2A', 'Boys', 'standard', 'Prof. Anil Verma', '+91-9876543212'],
    ['Cluster 2B Girls Hostel', 2, '2B', 'Girls', 'standard', 'Dr. Sunita Patel', '+91-9876543213'],
    ['Cluster 3A Boys Hostel', 3, '3A', 'Boys', 'standard', 'Dr. Vikram Singh', '+91-9876543214'],
    ['Cluster 3B Girls Hostel', 3, '3B', 'Girls', 'standard', 'Dr. Anjali Reddy', '+91-9876543215'],
    ['Cluster 4A Boys Hostel', 4, '4A', 'Boys', 'premium', 'Prof. Suresh Iyer', '+91-9876543216'],
    ['Cluster 4B Boys Hostel', 4, '4B', 'Boys', 'premium', 'Dr. Ramesh Gupta', '+91-9876543217'],
    ['Cluster 4C Boys Hostel', 4, '4C', 'Boys', 'premium', 'Prof. Manoj Joshi', '+91-9876543218'],
    ['Cluster 5A Girls Hostel', 5, '5A', 'Girls', 'premium', 'Dr. Kavita Desai', '+91-9876543219'],
    ['Cluster 5B Girls Hostel', 5, '5B', 'Girls', 'premium', 'Prof. Meera Nair', '+91-9876543220'],
    ['Cluster 5C Girls Hostel', 5, '5C', 'Girls', 'premium', 'Dr. Pooja Menon', '+91-9876543221'],
  ];
  const ids = {};
  for (const h of hostels) {
    const result = await run(
      'INSERT INTO HOSTEL(hostel_name,cluster,block,gender,hostel_type,total_floors,warden_name,contact_number) VALUES(?,?,?,?,?,6,?,?)',
      h
    );
    ids[h[2]] = result.insertId;
  }

  for (const h of hostels) {
    const hostelId = ids[h[2]];
    const premium = h[4] === 'premium';
    for (let floor = 0; floor <= 6; floor++) {
      if (floor === 0) {
        for (let m = 1; m <= 2; m++) {
          await run('INSERT INTO ROOM(hostel_id,floor_number,room_number,room_type,capacity,is_medical) VALUES(?,?,?,?,?,1)', [hostelId, floor, `M${m}`, 'Single', 1]);
        }
      }
      const perFloor = premium ? 8 : 6;
      for (let n = 1; n <= perFloor; n++) {
        const roomType = premium ? 'Single' : floor >= 5 ? 'Double' : 'Quad';
        const capacity = roomType === 'Single' ? 1 : roomType === 'Double' ? 2 : 4;
        await run('INSERT INTO ROOM(hostel_id,floor_number,room_number,room_type,capacity,is_medical) VALUES(?,?,?,?,?,0)', [hostelId, floor, `${floor}${String(n).padStart(2, '0')}`, roomType, capacity]);
      }
    }
  }

  const students = [
    ['U1CO1001', 'Aarav', 'Sharma', 'Male', 'UG', '1st Year', 'Computer Science'],
    ['U1EL1002', 'Ananya', 'Verma', 'Female', 'UG', '1st Year', 'Electronics'],
    ['U2ME1003', 'Rohan', 'Gupta', 'Male', 'UG', '2nd Year', 'Mechanical'],
    ['U2CS1004', 'Isha', 'Reddy', 'Female', 'UG', '2nd Year', 'Computer Science'],
    ['U3CE1005', 'Kabir', 'Singh', 'Male', 'UG', '3rd Year', 'Civil'],
    ['U3IT1006', 'Meera', 'Nair', 'Female', 'UG', '3rd Year', 'Information Technology'],
    ['P1DS2001', 'Nikhil', 'Mehta', 'Male', 'PG', '1st Year PG', 'Data Science'],
    ['P1AI2002', 'Sara', 'Khan', 'Female', 'PG', '1st Year PG', 'Artificial Intelligence'],
    ['D1CS3001', 'Vivek', 'Iyer', 'Male', 'PhD', 'PhD Year 1', 'Computer Science'],
    ['D1BT3002', 'Pooja', 'Menon', 'Female', 'PhD', 'PhD Year 1', 'Biotechnology'],
  ];
  for (const s of students) {
    const result = await run(
      `INSERT INTO STUDENT(roll_number,first_name,last_name,gender,program,year,year_num,department,phone,email,blood_group,emergency_contact)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
      [s[0], s[1], s[2], s[3], s[4], s[5], ynum(s[5]), s[6], '9876500000', `${s[0].toLowerCase()}@university.ac.in`, 'O+', '9876500000']
    );
    await run('INSERT INTO USERS(username,password,role,student_id) VALUES(?,?,?,?)', [s[0], bcrypt.hashSync('student123', 10), 'student', result.insertId]);
  }

  const firstRoom = block => one('SELECT R.* FROM ROOM R JOIN HOSTEL H ON R.hostel_id=H.hostel_id WHERE H.block=? AND R.is_medical=0 ORDER BY R.room_id LIMIT 1', [block]);
  for (const [studentId, room] of [[1, await firstRoom('1A')], [2, await firstRoom('1B')], [3, await firstRoom('4B')], [4, await firstRoom('5B')], [7, await firstRoom('4A')], [8, await firstRoom('5A')]]) {
    await addAllotment({ student_id: studentId, room_id: room.room_id, hostel_id: room.hostel_id, allotment_date: today(), academic_year: '2025-26', allotted_by: 'admin' });
  }

  await run('INSERT INTO STAFF(hostel_id,name,role,phone,email) VALUES(?,?,?,?,?),(?,?,?,?,?),(?,?,?,?,?)', [
    ids['1A'], 'Mahesh Kumar', 'Security Guard', '9000011111', 'mahesh@hostel.ac.in',
    ids['1B'], 'Sunita Devi', 'Housekeeping', '9000011112', 'sunita@hostel.ac.in',
    ids['4A'], 'Ramesh Yadav', 'Electrician', '9000011113', 'ramesh@hostel.ac.in',
  ]);
  await run(`INSERT INTO STAFF_DUTY(staff_id,floor_number,shift,start_time,end_time) VALUES
    (1,0,'Morning','08:00:00','16:00:00'),(2,2,'Evening','16:00:00','22:00:00'),(3,2,'Morning','09:00:00','17:00:00')`);
  await run('INSERT INTO ANNOUNCEMENT(admin_id,hostel_id,title,message,category,priority,date_posted,valid_until) VALUES(1,NULL,?,?,?,?,?,NULL)', [
    'Welcome to Smart Hostel Portal', 'Use this portal to view rooms, submit complaints, and track announcements.', 'General', 'Normal', today(),
  ]);
}

const ELIG_MAP = {
  'UG-1st Year': ['1A', '1B', '2A', '3B'],
  'UG-2nd Year': ['2B', '3A', '4B', '4C', '5B', '5C'],
  'UG-3rd Year': ['2B', '3A', '4A', '4B', '5A', '5B'],
  'UG-4th Year': ['2B', '3A', '4A', '4B', '5A', '5B'],
  'PG-1st Year PG': ['4A', '5A'],
  'PG-2nd Year PG': ['4A', '5A'],
  'PhD-PhD Year 1': ['4A', '5A'],
  'PhD-PhD Year 2': ['4A', '5A'],
  'PhD-PhD Year 3': ['4A', '5A'],
};

async function addAllotment(body) {
  const { student_id, room_id, hostel_id, allotment_date, academic_year, allotted_by } = body;
  if (!student_id || !room_id || !hostel_id) throw new Error('student_id, room_id, hostel_id are required');
  if (await one("SELECT * FROM ALLOTMENT WHERE student_id=? AND status='Active'", [student_id])) throw new Error('Student already has an active room allotment. Vacate existing room first.');

  const room = await one('SELECT * FROM ROOM WHERE room_id=?', [room_id]);
  const hostel = await one('SELECT * FROM HOSTEL WHERE hostel_id=?', [hostel_id]);
  const student = await one('SELECT * FROM STUDENT WHERE student_id=?', [student_id]);
  if (!room || !hostel || !student) throw new Error('Student, room, or hostel not found');
  if (room.is_medical) throw new Error('Medical rooms cannot be allotted to students');
  if (room.current_occupancy >= room.capacity) throw new Error(`Room is at full capacity (${room.current_occupancy}/${room.capacity})`);
  if ((student.gender === 'Male' && hostel.gender === 'Girls') || (student.gender === 'Female' && hostel.gender === 'Boys')) throw new Error(`Gender mismatch: Hostel ${hostel.block} is for ${hostel.gender} only`);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const old = await one('SELECT allotment_id FROM ALLOTMENT WHERE student_id=?', [student_id]);
    let allotmentId;
    let reactivated = false;
    if (old) {
      await conn.execute(
        `UPDATE ALLOTMENT SET room_id=?,hostel_id=?,allotment_date=?,academic_year=?,status='Active',allotted_by=?
         WHERE allotment_id=?`,
        [room_id, hostel_id, allotment_date || today(), academic_year || '2025-26', allotted_by || 'admin', old.allotment_id]
      );
      allotmentId = old.allotment_id;
      reactivated = true;
    } else {
      const [result] = await conn.execute(
        `INSERT INTO ALLOTMENT(student_id,room_id,hostel_id,allotment_date,academic_year,status,allotted_by)
         VALUES(?,?,?,?,?,'Active',?)`,
        [student_id, room_id, hostel_id, allotment_date || today(), academic_year || '2025-26', allotted_by || 'admin']
      );
      allotmentId = result.insertId;
    }
    if (!USE_DB_TRIGGERS || reactivated) {
      await conn.execute(`UPDATE ROOM
        SET current_occupancy = current_occupancy + 1,
            status = CASE WHEN current_occupancy + 1 >= capacity THEN 'Full' ELSE 'Available' END
        WHERE room_id=?`, [room_id]);
    }
    await conn.commit();
    return { allotment_id: allotmentId };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

app.post('/api/login', handle(async req => {
  const user = await one('SELECT * FROM USERS WHERE username=?', [req.body.username]);
  if (!user || !bcrypt.compareSync(req.body.password || '', user.password)) throw new Error('Invalid credentials');
  return { ok: true, user: { user_id: user.user_id, username: user.username, role: user.role, student_id: user.student_id, admin_id: user.admin_id } };
}));

app.get('/api/stats', handle(async () => ({
  totalStudents: (await one('SELECT COUNT(*) n FROM STUDENT')).n,
  totalRooms: (await one('SELECT COUNT(*) n FROM ROOM WHERE is_medical=0')).n,
  availableRooms: (await one("SELECT COUNT(*) n FROM ROOM WHERE status='Available' AND is_medical=0")).n,
  fullRooms: (await one("SELECT COUNT(*) n FROM ROOM WHERE status='Full' AND is_medical=0")).n,
  activeAllotments: (await one("SELECT COUNT(*) n FROM ALLOTMENT WHERE status='Active'")).n,
  pendingComplaints: (await one("SELECT COUNT(*) n FROM COMPLAINT WHERE status='Pending'")).n,
  inProgressComplaints: (await one("SELECT COUNT(*) n FROM COMPLAINT WHERE status='In Progress'")).n,
  totalHostels: (await one('SELECT COUNT(*) n FROM HOSTEL')).n,
})));

app.get('/api/hostels', handle(async () => all(`
  SELECT H.*, H.hostel_type AS type, H.contact_number AS contact,
    (SELECT COUNT(*) FROM ROOM R WHERE R.hostel_id=H.hostel_id AND R.is_medical=0) total_rooms,
    (SELECT COUNT(*) FROM ROOM R WHERE R.hostel_id=H.hostel_id AND R.status='Available' AND R.is_medical=0) avail_rooms,
    (SELECT COUNT(*) FROM ALLOTMENT A WHERE A.hostel_id=H.hostel_id AND A.status='Active') allotted
  FROM HOSTEL H ORDER BY H.cluster, H.block`)));

app.get('/api/hostels/:id', handle(async req => {
  const h = await one('SELECT H.*, H.hostel_type AS type, H.contact_number AS contact FROM HOSTEL H WHERE hostel_id=?', [req.params.id]);
  if (!h) throw new Error('Hostel not found');
  h.staff = await all('SELECT S.*, D.floor_number, D.shift, D.start_time, D.end_time FROM STAFF S LEFT JOIN STAFF_DUTY D ON S.staff_id=D.staff_id WHERE S.hostel_id=? ORDER BY S.role', [req.params.id]);
  return h;
}));

app.post('/api/hostels', handle(async req => {
  const result = await run('INSERT INTO HOSTEL(hostel_name,cluster,block,gender,hostel_type,warden_name,contact_number) VALUES(?,?,?,?,?,?,?)', [
    req.body.hostel_name || `Hostel ${req.body.block}`, req.body.cluster || 1, req.body.block, req.body.gender, req.body.hostel_type || req.body.type || 'standard', blank(req.body.warden_name), blank(req.body.contact_number || req.body.contact),
  ]);
  return { hostel_id: result.insertId };
}));

app.get('/api/rooms', handle(async req => {
  const { hostel_id, type, status, floor } = req.query;
  let sql = `SELECT R.*, R.floor_number AS floor, R.current_occupancy AS occupancy, H.block, H.gender, H.cluster
    FROM ROOM R JOIN HOSTEL H ON R.hostel_id=H.hostel_id WHERE 1=1`;
  const p = [];
  if (hostel_id) { sql += ' AND R.hostel_id=?'; p.push(hostel_id); }
  if (type) { sql += ' AND R.room_type=?'; p.push(type); }
  if (status) { sql += ' AND R.status=?'; p.push(status); }
  if (floor !== undefined && floor !== '') { sql += ' AND R.floor_number=?'; p.push(floor); }
  sql += ' ORDER BY H.cluster, H.block, R.floor_number, R.room_number';
  return all(sql, p);
}));

app.get('/api/rooms/:id', handle(async req => {
  const r = await one('SELECT R.*, R.floor_number AS floor, R.current_occupancy AS occupancy, H.block, H.gender FROM ROOM R JOIN HOSTEL H ON R.hostel_id=H.hostel_id WHERE R.room_id=?', [req.params.id]);
  if (!r) throw new Error('Room not found');
  r.residents = await all(`SELECT S.*, A.allotment_date, A.allotment_date AS allot_date, A.allotment_id
    FROM STUDENT S JOIN ALLOTMENT A ON S.student_id=A.student_id
    WHERE A.room_id=? AND A.status='Active'`, [req.params.id]);
  return r;
}));

app.post('/api/rooms', handle(async req => {
  const result = await run('INSERT INTO ROOM(hostel_id,floor_number,room_number,room_type,capacity,is_medical) VALUES(?,?,?,?,?,?)', [
    req.body.hostel_id, req.body.floor_number ?? req.body.floor ?? 0, req.body.room_number, req.body.room_type || 'Single', req.body.capacity || 1, req.body.is_medical ? 1 : 0,
  ]);
  return { room_id: result.insertId };
}));

app.get('/api/students', handle(async req => {
  const { q, year, program, gender, unallotted, hostel_id } = req.query;
  let sql = `SELECT S.*, A.allotment_id, A.room_id, A.hostel_id allotted_hostel_id, A.allotment_date, A.allotment_date AS allot_date,
      R.room_number, R.room_type, R.floor_number AS floor, H.block hostel_block, H.cluster hostel_cluster
    FROM STUDENT S
    LEFT JOIN ALLOTMENT A ON S.student_id=A.student_id AND A.status='Active'
    LEFT JOIN ROOM R ON A.room_id=R.room_id
    LEFT JOIN HOSTEL H ON A.hostel_id=H.hostel_id
    WHERE 1=1`;
  const p = [];
  if (q) { sql += ' AND (S.first_name LIKE ? OR S.last_name LIKE ? OR S.roll_number LIKE ? OR S.email LIKE ? OR S.department LIKE ?)'; const lq = `%${q}%`; p.push(lq, lq, lq, lq, lq); }
  if (year) { sql += ' AND S.year=?'; p.push(year); }
  if (program) { sql += ' AND S.program=?'; p.push(program); }
  if (gender) { sql += ' AND S.gender=?'; p.push(gender); }
  if (hostel_id) { sql += ' AND A.hostel_id=?'; p.push(hostel_id); }
  if (unallotted === 'true') sql += ' AND A.allotment_id IS NULL';
  sql += ' ORDER BY S.roll_number LIMIT 300';
  return all(sql, p);
}));

app.get('/api/students/:id', handle(async req => {
  const s = await one(`SELECT S.*, A.allotment_id, A.room_id, A.hostel_id allotted_hostel_id,
      A.allotment_date, A.allotment_date AS allot_date, R.room_number, R.room_type,
      R.floor_number AS floor, H.block hostel_block, H.warden_name, H.contact_number warden_contact
    FROM STUDENT S
    LEFT JOIN ALLOTMENT A ON S.student_id=A.student_id AND A.status='Active'
    LEFT JOIN ROOM R ON A.room_id=R.room_id
    LEFT JOIN HOSTEL H ON A.hostel_id=H.hostel_id
    WHERE S.student_id=?`, [req.params.id]);
  if (!s) throw new Error('Student not found');
  s.complaints = await all('SELECT * FROM COMPLAINT WHERE student_id=? ORDER BY complaint_id DESC LIMIT 20', [req.params.id]);
  return s;
}));

app.post('/api/students', handle(async req => {
  const r = req.body;
  const result = await run(`INSERT INTO STUDENT
    (first_name,last_name,gender,program,year,year_num,department,phone,email,roll_number,father_name,mother_name,address,blood_group,emergency_contact)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [
    r.first_name, blank(r.last_name), r.gender, r.program || 'UG', r.year || '1st Year', r.year_num || ynum(r.year),
    blank(r.department), blank(r.phone), blank(r.email), r.roll_number, blank(r.father_name), blank(r.mother_name), blank(r.address), blank(r.blood_group), blank(r.emergency_contact),
  ]);
  await run('INSERT INTO USERS(username,password,role,student_id) VALUES(?,?,?,?)', [r.roll_number, bcrypt.hashSync('student123', 10), 'student', result.insertId]);
  return { student_id: result.insertId };
}));

app.put('/api/students/:id', handle(async req => {
  const r = req.body;
  await run(`UPDATE STUDENT SET first_name=?,last_name=?,gender=?,program=?,year=?,year_num=?,department=?,
    phone=?,email=?,roll_number=COALESCE(?, roll_number),father_name=?,mother_name=?,address=?,blood_group=?,emergency_contact=?
    WHERE student_id=?`, [
    r.first_name, blank(r.last_name), r.gender, r.program, r.year, r.year_num || ynum(r.year), blank(r.department), blank(r.phone), blank(r.email), blank(r.roll_number),
    blank(r.father_name), blank(r.mother_name), blank(r.address), blank(r.blood_group), blank(r.emergency_contact), req.params.id,
  ]);
  return { ok: true };
}));

app.get('/api/eligible-hostels/:student_id', handle(async req => {
  const s = await one('SELECT * FROM STUDENT WHERE student_id=?', [req.params.student_id]);
  if (!s) throw new Error('Student not found');
  const blocks = ELIG_MAP[`${s.program}-${s.year}`] || [];
  if (!blocks.length) return [];
  const ph = blocks.map(() => '?').join(',');
  const g = s.gender === 'Male' ? 'Boys' : 'Girls';
  return all(`SELECT H.*, H.hostel_type AS type,
      (SELECT COUNT(*) FROM ROOM R WHERE R.hostel_id=H.hostel_id AND R.is_medical=0 AND R.current_occupancy<R.capacity) avail_rooms
    FROM HOSTEL H WHERE H.block IN (${ph}) AND H.gender=? ORDER BY H.cluster, H.block`, [...blocks, g]);
}));

app.get('/api/allotments', handle(async req => {
  const { hostel_id, q } = req.query;
  let sql = `SELECT A.*, A.allotment_date AS allot_date, S.first_name, S.last_name, S.roll_number, S.gender, S.program, S.year, S.department,
      R.room_number, R.room_type, R.floor_number AS floor, H.block, H.cluster
    FROM ALLOTMENT A JOIN STUDENT S ON A.student_id=S.student_id
    JOIN ROOM R ON A.room_id=R.room_id JOIN HOSTEL H ON A.hostel_id=H.hostel_id
    WHERE A.status='Active'`;
  const p = [];
  if (hostel_id) { sql += ' AND A.hostel_id=?'; p.push(hostel_id); }
  if (q) { sql += ' AND (S.first_name LIKE ? OR S.last_name LIKE ? OR S.roll_number LIKE ? OR R.room_number LIKE ?)'; const lq = `%${q}%`; p.push(lq, lq, lq, lq); }
  sql += ' ORDER BY A.allotment_id DESC LIMIT 300';
  return all(sql, p);
}));

app.post('/api/allotments', handle(async req => addAllotment({ ...req.body, allotment_date: req.body.allotment_date || req.body.allot_date })));

app.put('/api/allotments/:id/vacate', handle(async req => {
  const a = await one('SELECT * FROM ALLOTMENT WHERE allotment_id=?', [req.params.id]);
  if (!a || a.status !== 'Active') throw new Error('Active allotment not found');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute("UPDATE ALLOTMENT SET status='Inactive' WHERE allotment_id=?", [req.params.id]);
    if (!USE_DB_TRIGGERS) {
      await conn.execute(`UPDATE ROOM SET current_occupancy=GREATEST(0,current_occupancy-1),
        status=CASE WHEN GREATEST(0,current_occupancy-1) >= capacity THEN 'Full' ELSE 'Available' END WHERE room_id=?`, [a.room_id]);
    }
    await conn.commit();
    return { ok: true };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}));

app.get('/api/staff', handle(async req => {
  let sql = `SELECT S.*, H.block, D.floor_number duty_floor, D.shift, D.start_time, D.end_time
    FROM STAFF S LEFT JOIN HOSTEL H ON S.hostel_id=H.hostel_id
    LEFT JOIN STAFF_DUTY D ON S.staff_id=D.staff_id WHERE 1=1`;
  const p = [];
  if (req.query.hostel_id) { sql += ' AND S.hostel_id=?'; p.push(req.query.hostel_id); }
  sql += ' ORDER BY H.cluster, H.block, S.role';
  return all(sql, p);
}));

app.post('/api/staff', handle(async req => {
  const r = await run('INSERT INTO STAFF(hostel_id,name,role,phone,email) VALUES(?,?,?,?,?)', [blank(req.body.hostel_id), req.body.name, req.body.role, blank(req.body.phone), blank(req.body.email)]);
  if (req.body.shift) await run('INSERT INTO STAFF_DUTY(staff_id,floor_number,shift,start_time,end_time) VALUES(?,?,?,?,?)', [r.insertId, 0, req.body.shift, '08:00:00', '16:00:00']);
  return { staff_id: r.insertId };
}));

app.get('/api/complaints', handle(async req => {
  const { hostel_id, status, student_id, q } = req.query;
  let sql = `SELECT C.*, C.complaint_type AS type, C.date_raised AS raised_date, C.date_resolved AS resolved_date,
      S.first_name, S.last_name, S.roll_number, H.block
    FROM COMPLAINT C JOIN STUDENT S ON C.student_id=S.student_id
    LEFT JOIN HOSTEL H ON C.hostel_id=H.hostel_id WHERE 1=1`;
  const p = [];
  if (hostel_id) { sql += ' AND C.hostel_id=?'; p.push(hostel_id); }
  if (status) { sql += ' AND C.status=?'; p.push(status); }
  if (student_id) { sql += ' AND C.student_id=?'; p.push(student_id); }
  if (q) { sql += ' AND (S.first_name LIKE ? OR S.last_name LIKE ? OR C.description LIKE ? OR C.complaint_type LIKE ?)'; const lq = `%${q}%`; p.push(lq, lq, lq, lq); }
  sql += ' ORDER BY C.complaint_id DESC LIMIT 300';
  return all(sql, p);
}));

app.post('/api/complaints', handle(async req => {
  const r = await run(`INSERT INTO COMPLAINT(student_id,hostel_id,room_id,complaint_type,description,status,priority,date_raised)
    VALUES(?,?,?,?,?,'Pending',?,?)`, [req.body.student_id, blank(req.body.hostel_id), blank(req.body.room_id), req.body.complaint_type || req.body.type, req.body.description, req.body.priority || 'Normal', today()]);
  return { complaint_id: r.insertId };
}));

app.put('/api/complaints/:id', handle(async req => {
  if (req.body.status === 'Resolved') await run("UPDATE COMPLAINT SET status='Resolved', date_resolved=? WHERE complaint_id=?", [today(), req.params.id]);
  else await run('UPDATE COMPLAINT SET status=? WHERE complaint_id=?', [req.body.status, req.params.id]);
  return { ok: true };
}));

app.get('/api/announcements', handle(async req => {
  if (req.query.hostel_id) {
    return all(`SELECT AN.*, AN.announcement_id AS ann_id, AN.date_posted AS posted_date, A.name AS posted_by, H.block
      FROM ANNOUNCEMENT AN LEFT JOIN ADMIN A ON AN.admin_id=A.admin_id LEFT JOIN HOSTEL H ON AN.hostel_id=H.hostel_id
      WHERE AN.hostel_id=? OR AN.hostel_id IS NULL ORDER BY AN.announcement_id DESC`, [req.query.hostel_id]);
  }
  return all(`SELECT AN.*, AN.announcement_id AS ann_id, AN.date_posted AS posted_date, A.name AS posted_by, H.block
    FROM ANNOUNCEMENT AN LEFT JOIN ADMIN A ON AN.admin_id=A.admin_id LEFT JOIN HOSTEL H ON AN.hostel_id=H.hostel_id
    ORDER BY AN.announcement_id DESC LIMIT 100`);
}));

app.post('/api/announcements', handle(async req => {
  const r = await run(`INSERT INTO ANNOUNCEMENT(admin_id,hostel_id,title,message,category,priority,date_posted,valid_until)
    VALUES(?,?,?,?,?,?,?,?)`, [req.body.admin_id || 1, blank(req.body.hostel_id), req.body.title, req.body.message, req.body.category || 'General', req.body.priority || 'Normal', today(), blank(req.body.valid_until)]);
  return { announcement_id: r.insertId };
}));

app.delete('/api/announcements/:id', handle(async req => {
  await run('DELETE FROM ANNOUNCEMENT WHERE announcement_id=?', [req.params.id]);
  return { ok: true };
}));

const SQL_QUERIES = {
  student_room_join: { label: 'Student -> Room Mapping (JOIN)', sql: `SELECT S.student_id, CONCAT(S.first_name,' ',COALESCE(S.last_name,'')) AS student_name, R.room_number, R.floor_number, H.block AS hostel FROM STUDENT S JOIN ALLOTMENT A ON S.student_id=A.student_id JOIN ROOM R ON A.room_id=R.room_id JOIN HOSTEL H ON A.hostel_id=H.hostel_id WHERE A.status='Active' ORDER BY H.block, R.room_number LIMIT 100` },
  available_rooms: { label: 'Available Rooms (WHERE)', sql: `SELECT R.room_id, R.room_number, R.room_type, R.capacity, R.current_occupancy, H.block AS hostel, R.floor_number FROM ROOM R JOIN HOSTEL H ON R.hostel_id=H.hostel_id WHERE R.status='Available' AND R.is_medical=0 ORDER BY H.block, R.floor_number LIMIT 100` },
  pending_complaints: { label: 'Pending Complaints', sql: `SELECT C.complaint_id, CONCAT(S.first_name,' ',COALESCE(S.last_name,'')) AS student, S.roll_number, H.block AS hostel, C.complaint_type, C.description, C.priority, C.date_raised FROM COMPLAINT C JOIN STUDENT S ON C.student_id=S.student_id LEFT JOIN HOSTEL H ON C.hostel_id=H.hostel_id WHERE C.status='Pending' ORDER BY FIELD(C.priority,'Critical','High','Normal'), C.date_raised` },
  complaints_per_room: { label: 'Complaints per Room (GROUP BY)', sql: `SELECT R.room_number, H.block AS hostel, COUNT(*) AS total_complaints FROM COMPLAINT C JOIN ROOM R ON C.room_id=R.room_id JOIN HOSTEL H ON R.hostel_id=H.hostel_id GROUP BY C.room_id ORDER BY total_complaints DESC` },
  staff_floor2: { label: 'Staff on Floor 2 (WHERE + JOIN)', sql: `SELECT S.name, S.role, D.shift, D.start_time, D.end_time, H.block FROM STAFF S JOIN STAFF_DUTY D ON S.staff_id=D.staff_id JOIN HOSTEL H ON S.hostel_id=H.hostel_id WHERE D.floor_number=2` },
  full_rooms: { label: 'Full Rooms (occupancy = capacity)', sql: `SELECT R.room_id, R.room_number, R.room_type, R.capacity, H.block AS hostel FROM ROOM R JOIN HOSTEL H ON R.hostel_id=H.hostel_id WHERE R.current_occupancy >= R.capacity AND R.is_medical=0 ORDER BY H.block` },
  no_complaints: { label: 'Students with No Complaints (LEFT JOIN)', sql: `SELECT S.student_id, CONCAT(S.first_name,' ',COALESCE(S.last_name,'')) AS name, S.department, S.program, S.year FROM STUDENT S LEFT JOIN COMPLAINT C ON S.student_id=C.student_id WHERE C.complaint_id IS NULL ORDER BY S.program, S.year LIMIT 100` },
  rooms_per_hostel: { label: 'Rooms per Hostel (GROUP BY)', sql: `SELECT H.block AS hostel, H.gender, COUNT(*) AS total_rooms, SUM(R.capacity) AS total_capacity, SUM(R.current_occupancy) AS occupied, SUM(R.capacity-R.current_occupancy) AS vacant FROM ROOM R JOIN HOSTEL H ON R.hostel_id=H.hostel_id WHERE R.is_medical=0 GROUP BY H.hostel_id ORDER BY H.cluster, H.block` },
  complaint_status: { label: 'Complaint Status Summary', sql: `SELECT status, COUNT(*) AS count FROM COMPLAINT GROUP BY status ORDER BY count DESC` },
  unallotted_students: { label: 'Unallotted Students', sql: `SELECT S.roll_number, CONCAT(S.first_name,' ',COALESCE(S.last_name,'')) AS name, S.gender, S.program, S.year, S.department FROM STUDENT S LEFT JOIN ALLOTMENT A ON S.student_id=A.student_id AND A.status='Active' WHERE A.allotment_id IS NULL ORDER BY S.program, S.year LIMIT 100` },
  year_hostel_map: { label: 'Year-wise Hostel Occupancy', sql: `SELECT H.block AS hostel, H.gender, S.program, S.year, COUNT(*) AS students FROM ALLOTMENT A JOIN STUDENT S ON A.student_id=S.student_id JOIN HOSTEL H ON A.hostel_id=H.hostel_id WHERE A.status='Active' GROUP BY H.hostel_id, S.program, S.year ORDER BY H.block, S.program, S.year` },
};

app.get('/api/queries', handle(async () => Object.entries(SQL_QUERIES).map(([key, q]) => ({ key, label: q.label }))));

app.post('/api/query', handle(async req => {
  const q = SQL_QUERIES[req.body.key];
  if (!q) throw new Error('Unknown query key');
  const rows = await all(q.sql);
  return { label: q.label, sql: q.sql, rows, count: rows.length };
}));

app.post('/api/repair-rooms', handle(async () => {
  await repairRooms();
  const available = (await one("SELECT COUNT(*) n FROM ROOM WHERE status='Available' AND is_medical=0")).n;
  const full = (await one("SELECT COUNT(*) n FROM ROOM WHERE status='Full' AND is_medical=0")).n;
  return { ok: true, available, full };
}));

app.get('*', (req, res) => res.sendFile(path.join(__dirname, '../public/index.html')));

bootDatabase()
  .then(() => {
    app.listen(PORT, async () => {
      const s = await one(`SELECT
        (SELECT COUNT(*) FROM STUDENT) students,
        (SELECT COUNT(*) FROM ROOM) rooms,
        (SELECT COUNT(*) FROM ALLOTMENT WHERE status='Active') allotments`);
      console.log(`\nSmart Hostel Management System running at http://localhost:${PORT}`);
      console.log(`MySQL: ${DB_CONFIG.user}@${DB_CONFIG.host}:${DB_CONFIG.port}/${DB_CONFIG.database}`);
      console.log(`Loaded ${s.students} students, ${s.rooms} rooms, ${s.allotments} active allotments\n`);
    });
  })
  .catch(err => {
    console.error('\nCould not start server.');
    console.error('Check that MySQL is running and DB_USER / DB_PASSWORD are correct.');
    console.error(err.message);
    process.exit(1);
  });
