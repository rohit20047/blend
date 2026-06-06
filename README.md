# BloodBridge

BloodBridge is a patient-donor coordination platform designed to establish rotational donor bridges for individuals requiring blood transfusions. It uses geodesic proximity matching (via the Haversine formula) to connect patients to the 8 closest compatible, available donors.

## Repository Architecture

This repository contains the full application stack:
1. **Express Backend**: Found in `src/` and running on port `3000`. Connects to AWS DynamoDB to manage patients, donors, and bridges.
2. **Admin Console (`bloodbridge-frontend`)**: React + Vite application running on port `5174`. Used by coordinators to scan matching donor pools, review contact details, and confirm bridge matches.
3. **Hospital Console (`bloodbridge-hospital-frontend`)**: React + Vite application running on port `5175`. Used by hospital operators to register new transfusion requests and receive real-time status notifications.

---

## Local Setup

### 1. Prerequisites
* **Node.js** (v20+ recommended)
* **AWS Credentials** configured locally (with access to DynamoDB tables: `bloodbridge_patients`, `bloodbridge_donors`, `bloodbridge_bridges`, `bloodbridge_bridge_members`).

### 2. Backend Setup
1. From the project root, create a `.env` file:
   ```env
   PORT=3000
   AWS_REGION=us-east-1
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the backend:
   ```bash
   npm start
   ```

### 3. Admin Console Setup
1. Navigate to the admin folder:
   ```bash
   cd bloodbridge-frontend
   ```
2. Install dependencies and start the dev server:
   ```bash
   npm install
   npm run dev
   ```
   The portal will open on `http://localhost:5174/`.

### 4. Hospital Console Setup
1. Navigate to the hospital folder:
   ```bash
   cd bloodbridge-hospital-frontend
   ```
2. Install dependencies and start the dev server:
   ```bash
   npm install
   npm run dev
   ```
   The portal will open on `http://localhost:5175/`.

---

## Deployment
For instructions on deploying the backend to an **AWS EC2** instance and the frontends to **AWS S3 static site hosting**, refer to [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).
