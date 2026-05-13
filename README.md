[README_HostelSync.md](https://github.com/user-attachments/files/27729346/README_HostelSync.md)
# SmartHostelManagementSystem
SmartHostelManagementSystem# HostelSync 🏨

> A full-stack Smart Hostel Management System — database-driven, trigger-automated, and built to replace manual hostel record-keeping with a structured, real-world relational system.

[![Language](https://img.shields.io/badge/Backend-Node.js-green.svg)](https://nodejs.org)
[![Database](https://img.shields.io/badge/Database-MySQL-blue.svg)](https://www.mysql.com/)
[![Frontend](https://img.shields.io/badge/Frontend-HTML%2FCSS%2FJS-orange.svg)](https://developer.mozilla.org/en-US/docs/Web)
[![License](https://img.shields.io/badge/License-MIT-lightgrey.svg)](#license)

---

## 📋 Table of Contents

- [Overview](#overview)
- [Why This Project?](#why-this-project)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Database Design](#database-design)
- [Triggers](#triggers)
- [Stored Procedures & Functions](#stored-procedures--functions)
- [Views](#views)
- [Getting Started](#getting-started)
- [Usage](#usage)
- [Sample Queries](#sample-queries)
- [Roadmap](#roadmap)
- [Limitations](#limitations)
- [Authors](#authors)
- [References](#references)

---

## Overview

**HostelSync** is a database-driven hostel management application designed to efficiently handle the full lifecycle of hostel operations — student accommodation, room allocation, complaint tracking, staff duty scheduling, and administrative communication.

The system is built on a **3NF-normalized relational database** in MySQL, integrated with a **Node.js/Express.js REST API backend** and an **HTML/CSS/JS frontend**. It demonstrates core DBMS concepts including normalization, functional dependencies, constraints, triggers, stored procedures, stored functions, views, and transactions — all applied to a practical, real-world problem.

Built as a DBMS course project at **Shiv Nadar University** (Group 38, April 2026).

---

## Why This Project?

Traditional hostel management in institutions relies on manual record-keeping, which causes:

- ❌ No clear tracking of which student is assigned to which room
- ❌ No real-time visibility into room availability and occupancy
- ❌ Inefficient, untracked complaint handling
- ❌ No structured system to identify which staff member is on duty on a given floor
- ❌ Communication gaps between administration and students

HostelSync addresses all of these with a centralized relational database, automated triggers, and a clean REST API interface — replacing spreadsheets and manual processes with a structured, reliable system.

---

## Features

- 🏠 **Room Allocation** — Full allotment flow with gender compatibility check, capacity enforcement, and medical room restriction; enforced via both stored procedures and triggers
- 📊 **Real-time Occupancy Tracking** — Room `current_occupancy` and `status` auto-updated via INSERT/UPDATE triggers on the ALLOTMENT table
- 🔒 **One-Student-One-Room Constraint** — UNIQUE constraint on `student_id` in ALLOTMENT ensures no double-allotment
- 🛠️ **Complaint Management** — Students raise complaints linked to their room and hostel; tracked with priority (`Critical`, `High`, `Normal`) and status (`Pending`, `In Progress`, `Resolved`)
- 👷 **Staff Duty Scheduling** — Floor-wise, shift-based duty assignments for Cleaners, Electricians, and Security Guards
- 📢 **Admin Announcements** — Hostel-targeted or global announcements with expiry dates, posted by admin accounts
- 🔍 **5 Database Views** — Pre-built views for student-room details, hostel occupancy summary, pending complaints, room residents, and unallotted students
- ⚙️ **5 Stored Procedures** — `GetAvailableRooms`, `GetStudentFullProfile`, `AllotRoom`, `VacateRoom`, `GetHostelStats`
- 🧮 **4 Stored Functions** — `TotalStudentsInRoom`, `GetRoomStatus`, `IsStudentAllotted`, `GetPendingComplaintsCount`
- 🔄 **Transaction Safety** — Room allotment wrapped in atomic transactions; any failure triggers full rollback

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | HTML5, CSS3, JavaScript |
| **Backend** | Node.js, Express.js |
| **Database** | MySQL |
| **DB Modelling** | MySQL Workbench |
| **API Style** | REST (HTTP → JSON) |

---

## Architecture

### 3-Tier Architecture

```
┌─────────────────────┐     HTTP Request      ┌─────────────────────┐     SQL Query      ┌──────────────┐
│   CLIENT TIER       │ ──────────────────▶  │  BUSINESS LOGIC     │ ─────────────────▶ │  DATABASE    │
│                     │                       │  TIER               │                    │  TIER        │
│  HTML / CSS / JS    │                       │  Node.js            │                    │  MySQL       │
│  Chrome Browser     │ ◀──────────────────  │  Express.js         │ ◀───────────────── │              │
│  Desktop            │     HTML Response     │  Application Server │    MySQL Data       │  hosteldb    │
└─────────────────────┘                       └─────────────────────┘                    └──────────────┘
```

### Request Flow

```
User Action
    │
    ▼
API Request (HTTP)
    │
    ▼
Express.js Server
    ├── Successful ──▶ Save to MySQL ──▶ Response ──▶ User
    └── Error ──▶ Error Message ──▶ User
```

---

## Database Design

### Schema Overview

The database (`hosteldb`) consists of **10 interrelated entities** and **5 views**:

```sql
mysql> SHOW TABLES;
+------------------------------+
| Tables_in_hosteldb           |
+------------------------------+
| admin                        |
| allotment                    |
| announcement                 |
| complaint                    |
| hostel                       |
| room                         |
| staff                        |
| staff_duty                   |
| student                      |
| users                        |
| vw_hostel_occupancy_summary  |
| vw_pending_complaints        |
| vw_room_with_residents       |
| vw_student_room_details      |
| vw_unallotted_students       |
+------------------------------+
15 rows in set (0.05 sec)
```

### Entity Summary

| Table | Purpose | Key Constraints |
|---|---|---|
| `hostel` | Hostel records | `block` UNIQUE, `gender` CHECK ('Boys','Girls') |
| `room` | Room records per hostel | FK → hostel, `(hostel_id, room_number)` UNIQUE |
| `student` | Student personal details | `email` UNIQUE, `roll_number` UNIQUE |
| `admin` | Admin accounts | `email` UNIQUE |
| `allotment` | Room allocation records | `student_id` UNIQUE (one-student-one-room) |
| `staff` | Staff members | FK → hostel |
| `staff_duty` | Shift schedules | FK → staff |
| `complaint` | Student complaints | FK → student, room, hostel |
| `announcement` | Admin notices | FK → admin, hostel |
| `users` | Login credentials | FK → student or admin |

### Normalization

All tables satisfy **Third Normal Form (3NF)**:

- ✅ **1NF** — All attributes are atomic; no repeating groups
- ✅ **2NF** — Single-column primary keys throughout; no partial dependencies
- ✅ **3NF** — No transitive dependencies; e.g. `room` stores only `hostel_id`, not `hostel_name`

> **Controlled denormalization:** `hostel_id` is intentionally stored in `allotment` and `complaint` alongside `room_id` for performance optimization (avoids joins on hot queries). This is an accepted real-world pattern.

### Key Relationships

| Relationship | Cardinality | Enforcement |
|---|---|---|
| Hostel → Room | 1 : Many | FK on `room.hostel_id` |
| Student → Allotment | 1 : 1 | UNIQUE on `allotment.student_id` |
| Room → Allotment | 1 : Many | FK on `allotment.room_id` |
| Student → Complaint | 1 : Many | FK on `complaint.student_id` |
| Staff → Staff_Duty | 1 : Many | FK on `staff_duty.staff_id` |
| Admin → Announcement | 1 : Many | FK on `announcement.admin_id` |
| Student → Users | 1 : 1 | FK on `users.student_id` |
| Admin → Users | 1 : 1 | FK on `users.admin_id` |

---

## Triggers

Three triggers automate real-time room state management with zero manual intervention:

### Trigger 1 — `after_allotment_insert` (INSERT)
Fires after a new allotment record is created.
- Increments `current_occupancy` on the assigned room
- Sets room `status` to `'Full'` if `current_occupancy >= capacity`, else `'Available'`

```sql
CREATE TRIGGER after_allotment_insert
AFTER INSERT ON ALLOTMENT
FOR EACH ROW
BEGIN
    UPDATE ROOM
    SET current_occupancy = current_occupancy + 1,
        status = CASE WHEN current_occupancy + 1 >= capacity THEN 'Full' ELSE 'Available' END
    WHERE room_id = NEW.room_id;
END$$
```

### Trigger 2 — `after_allotment_vacate` (UPDATE)
Fires when an allotment status changes from `'Active'` → `'Inactive'`.
- Safely decrements `current_occupancy` (never below 0 via `GREATEST()`)
- Updates room status accordingly

### Trigger 3 — `before_allotment_insert` (BEFORE INSERT — Validation)
Fires before a new allotment is created. Blocks invalid allocations:
- 🚫 Medical rooms cannot be allotted to students
- 🚫 Full rooms cannot be allotted
- 🚫 Gender mismatch between student and hostel is rejected

```sql
IF v_med = 1 THEN
    SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'ERROR: Medical rooms cannot be allotted to students.';
END IF;

IF v_occ >= v_cap THEN
    SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'ERROR: Room is already at full capacity.';
END IF;

IF (v_stu_gen = 'Male' AND v_hos_gen = 'Girls') OR
   (v_stu_gen = 'Female' AND v_hos_gen = 'Boys') THEN
    SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'ERROR: Gender mismatch between student and hostel.';
END IF;
```

---

## Stored Procedures & Functions

### Stored Procedures

| Procedure | Purpose | Syntax |
|---|---|---|
| `GetAvailableRooms` | All available non-medical rooms in a hostel | `CALL GetAvailableRooms(hostel_id)` |
| `GetStudentFullProfile` | Student details + room + complaints + announcements | `CALL GetStudentFullProfile(student_id)` |
| `AllotRoom` | Full allotment with validations + success/fail message | `CALL AllotRoom(student_id, room_id, hostel_id, date, year, allotted_by, @result, @msg)` |
| `VacateRoom` | Mark allotment inactive; triggers update occupancy | `CALL VacateRoom(allotment_id, @result, @msg)` |
| `GetHostelStats` | Occupancy stats: total rooms, occupied, vacant, % | `CALL GetHostelStats(hostel_id)` |

### Stored Functions

| Function | Returns | Purpose |
|---|---|---|
| `TotalStudentsInRoom(room_id)` | `INT` | Count of active students in a room |
| `GetRoomStatus(room_id)` | `VARCHAR` — `'Full'` / `'Partial'` / `'Available'` | Current room availability state |
| `IsStudentAllotted(student_id)` | `TINYINT` — `1` / `0` | Whether student has an active allotment |
| `GetPendingComplaintsCount(hostel_id)` | `INT` | Total pending complaints for a hostel |

---

## Views

| View | Purpose |
|---|---|
| `vw_student_room_details` | Full student profile with room, hostel, and warden contact |
| `vw_hostel_occupancy_summary` | Per-hostel stats: total rooms, capacity, occupied, vacant, occupancy % |
| `vw_pending_complaints` | All Pending/In-Progress complaints with priority and days pending |
| `vw_room_with_residents` | Room details joined with current active residents |
| `vw_unallotted_students` | All students without an active room allotment |

---

## Getting Started

### Prerequisites

- Node.js v18+
- MySQL 8.0+
- MySQL Workbench (optional, for schema visualization)
- npm

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/YOUR_USERNAME/HostelSync.git
cd HostelSync

# 2. Install dependencies
npm install

# 3. Set up the database
#    Open MySQL Workbench or mysql CLI and run:
mysql -u root -p < db/schema.sql

# 4. Configure environment variables
cp .env.example .env
# Edit .env:
# DB_HOST=localhost
# DB_USER=root
# DB_PASSWORD=your_password
# DB_NAME=hosteldb
# PORT=3000

# 5. Start the server
node app.js
```

Open `http://localhost:3000` in your browser.

### Environment Variables

```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=hosteldb
PORT=3000
```

---

## Usage

### Student Flow

```bash
# 1. Student registers / logs in via the Users table
# 2. Student views available rooms
CALL GetAvailableRooms(1);    -- hostel_id = 1

# 3. Admin allots a room
CALL AllotRoom(5, 3, 1, '2026-04-19', '2025-26', 'Warden', @result, @msg);
SELECT @result, @msg;         -- 1, 'Room allotted successfully.'

# 4. Student raises a complaint via the frontend
# 5. Admin posts an announcement
```

### Admin Flow

```bash
# Check hostel occupancy
CALL GetHostelStats(0);       -- 0 = all hostels

# View pending complaints
SELECT * FROM vw_pending_complaints;

# Vacate a student's room
CALL VacateRoom(12, @result, @msg);
SELECT @result, @msg;         -- 1, 'Room vacated successfully.'
```

### Check Room Status (Function)

```sql
SELECT GetRoomStatus(3);              -- 'Partial'
SELECT TotalStudentsInRoom(3);        -- 2
SELECT IsStudentAllotted(5);          -- 1 (yes)
SELECT GetPendingComplaintsCount(1);  -- 3
```

---

## Sample Queries

### Student–Room Mapping (JOIN)

```sql
SELECT s.student_id, s.first_name, s.last_name, r.room_number, h.hostel_name
FROM STUDENT s
JOIN ALLOTMENT a ON s.student_id = a.student_id
JOIN ROOM r ON a.room_id = r.room_id
JOIN HOSTEL h ON r.hostel_id = h.hostel_id
WHERE a.status = 'Active';
```

### Available Rooms

```sql
SELECT room_id, room_number, capacity, current_occupancy
FROM ROOM
WHERE current_occupancy < capacity
AND is_medical = 0;
```

### Complaint Tracking

```sql
SELECT c.complaint_id, s.first_name, r.room_number,
       c.complaint_type, c.status, c.date_raised
FROM COMPLAINT c
JOIN STUDENT s ON c.student_id = s.student_id
JOIN ROOM r ON c.room_id = r.room_id
WHERE c.status = 'Pending';
```

### Staff Duty by Floor

```sql
SELECT st.name, st.role, sd.floor_number, sd.shift, sd.start_time, sd.end_time
FROM STAFF st
JOIN STAFF_DUTY sd ON st.staff_id = sd.staff_id
ORDER BY sd.floor_number;
```

### Hostel Occupancy (GROUP BY)

```sql
SELECT hostel_id,
       COUNT(room_id) AS total_rooms,
       SUM(current_occupancy) AS total_students
FROM ROOM
GROUP BY hostel_id;
```

---

## Roadmap

### Planned Features

- [ ] Cloud deployment on AWS / Azure
- [ ] Mobile application (React Native)
- [ ] Email/SMS notification system for allotments and complaints
- [ ] Payment and fee management integration
- [ ] Advanced analytics dashboard with charts
- [ ] Dynamic threshold configuration (configurable allotment rules)
- [ ] Multi-institution / multi-tenant support

---

## Limitations

- **Controlled redundancy** — `hostel_id` is stored in `allotment` and `complaint` alongside `room_id`, slightly deviating from strict 3NF for query performance. This is intentional.
- **No allotment history** — The schema tracks current allotment status but does not maintain a complete historical log of all student movements over time.
- **App-level constraints** — Some complex validations (gender compatibility, medical room checks) are enforced at the application/trigger level rather than purely in the schema.
- **Single institution** — The schema is designed for one institution and lacks partitioning or multi-tenant architecture for larger-scale deployment.

---

## Contributing

Pull requests are welcome. For significant changes, open an issue first.

```bash
# Branch naming
feature/your-feature-name
fix/what-you-are-fixing

# Commit convention
feat: add email notification on room allotment
fix: resolve occupancy trigger not firing on vacate
docs: update stored procedure usage examples
```

---

## Authors

Built as a DBMS course project at **Shiv Nadar University** (Group 38).
Submitted: **19 April 2026** | Instructor: Mrs. Sonia Khetarpaul

| Name | Roll Number |
|---|---|
| Rahul Vaidhya | 2410110259 |
| Tushar Pandey | 2410110363 |
| Aaryaman Rana | 2410110392 |
| Talish Kundra | 2410110353 |
| Pranav Choudhary | 2410110240 |
| Jayant Kumar | 2210110323 |

**Rahul Vaidhya** — [LinkedIn](https://linkedin.com/in/YOUR_USERNAME) · [GitHub](https://github.com/YOUR_USERNAME) · rahulvaidhya.ragz@gmail.com

---

## References

1. Silberschatz, Korth, Sudarshan — *Database System Concepts*
2. Elmasri, Navathe — *Fundamentals of Database Systems*
3. MySQL Official Documentation — https://dev.mysql.com/doc/
4. Node.js Documentation — https://nodejs.org
5. Express.js Documentation — https://expressjs.com

---

## License

This project is licensed under the MIT License.

