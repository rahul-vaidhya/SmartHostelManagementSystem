# Smart Hostel Management System

## Overview

This project is a database-driven application for managing hostel operations such as student accommodation, room allocation, complaints, staff duties, and announcements. It demonstrates core DBMS concepts along with a basic Node.js and MySQL integration.

---

## Tech Stack

Frontend: HTML, CSS, JavaScript
Backend: Node.js, Express.js
Database: MySQL

---

## Database Tables

STUDENT
HOSTEL
ROOM
ALLOTMENT
STAFF
STAFF_DUTY
COMPLAINT
ADMIN
ANNOUNCEMENT
USERS

---

## Features

* Student and room management
* Room allocation system
* Complaint tracking
* Staff duty management
* Admin announcements

---

## How to Run

1. Install:

   * Node.js
   * MySQL Server
   * MySQL Workbench

2. Setup Database:

   * Open MySQL Workbench
   * Import the SQL file
   * Execute all queries

3. Configure Backend:

   * Open project files
   * Update MySQL credentials

4. Start Application:
   npm install
   npm start

5. Open Browser:
   http://localhost:3000

The application will run locally and connect to the MySQL database.

---

## Execution Summary

We connected the Node.js backend to a local MySQL database using credentials and ran the application on localhost:3000 using npm start.

---

## Sample Queries

* Student and room mapping using JOIN
* Available rooms using conditions
* Complaint tracking
* Staff duty queries
* Aggregation using GROUP BY

---

## Limitations

* Designed for a single institution
* Limited scalability for large datasets
* Some constraints handled at application level
* No advanced indexing
* No full history tracking

---

## Conclusion

This project demonstrates the implementation of DBMS concepts in a structured and practical way, providing a functional solution for hostel management.
