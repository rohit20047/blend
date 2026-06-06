# BloodBridge AWS Deployment Guide

This guide provides step-by-step instructions to deploy the BloodBridge application to production using AWS services:
1. **Express Backend**: Deployed to an **AWS EC2** instance (Ubuntu Linux) with Nginx as a reverse proxy, PM2 for process management, and Let's Encrypt for SSL.
2. **Admin Frontend (`bloodbridge-frontend`)**: Deployed as a static website to an **AWS S3** bucket.
3. **Hospital Frontend (`bloodbridge-hospital-frontend`)**: Deployed as a static website to a separate **AWS S3** bucket.

```mermaid
graph TD
    subgraph Clients
        H[Hospital Staff]
        A[Admin Coordinator]
    end

    subgraph AWS Cloud
        S3_H[Hospital S3 Bucket]
        S3_A[Admin S3 Bucket]
        
        subgraph EC2 Instance
            Nginx[Nginx Reverse Proxy]
            Node[Node.js Express App]
            PM2[PM2 Process Manager]
        end
        
        Dynamo[Amazon DynamoDB]
    end

    H -->|Access UI| S3_H
    A -->|Access UI| S3_A
    
    S3_H -->|HTTPS Requests| Nginx
    S3_A -->|HTTPS Requests| Nginx
    
    Nginx -->|Proxy Pass (Port 3000)| Node
    Node -->|PM2 Monitor| PM2
    
    Node -->|AWS SDK (IAM Role)| Dynamo
```

---

## Part 1: Backend Deployment on AWS EC2

### Step 1: Create an IAM Role for EC2
To avoid hardcoding AWS Access Keys on the EC2 server, configure an IAM Role:
1. Open the **IAM Console** in AWS.
2. Go to **Roles** -> **Create Role**.
3. Choose **AWS service** and select **EC2** as the trusted entity.
4. Search for and attach the policy `AmazonDynamoDBFullAccess` (or create a custom policy restricting access to the specific `bloodbridge_` tables).
5. Name the role `BloodBridgeEC2DynamoDBRole` and click **Create**.

### Step 2: Launch the EC2 Instance
1. Go to the **EC2 Console** -> **Instances** -> **Launch Instance**.
2. Select **Ubuntu Server 22.04 LTS (HVM)** or **Ubuntu 24.04 LTS**.
3. Choose instance type (e.g. `t3.micro` or `t2.micro` which is Free Tier eligible).
4. Select or create an SSH Key Pair (`bloodbridge-key.pem`).
5. Under **Network settings**, configure Security Group rules:
   * **SSH** (Port 22): Restrict to your IP (recommended) or set to Anywhere (`0.0.0.0/0`).
   * **HTTP** (Port 80): Set to Anywhere (`0.0.0.0/0`).
   * **HTTPS** (Port 443): Set to Anywhere (`0.0.0.0/0`).
6. Under **Advanced details**, set **IAM instance profile** to `BloodBridgeEC2DynamoDBRole` (the role created in Step 1).
7. Launch the instance.

### Step 3: Connect and Install Dependencies
SSH into your instance:
```bash
ssh -i "bloodbridge-key.pem" ubuntu@<your-ec2-public-ip>
```
Update packages and install Node.js (v20 LTS), Git, Nginx, and PM2:
```bash
# Update packages
sudo apt update && sudo apt upgrade -y

# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Verify Node.js and NPM versions
node -v
npm -v

# Install PM2 globally
sudo npm install pm2 -g

# Install Nginx
sudo apt install nginx -y
```

### Step 4: Clone & Configure the Backend App
1. Clone your backend repository into a directory (e.g., `/var/www/bloodbridge-backend`):
   ```bash
   sudo mkdir -p /var/www
   sudo chown -R ubuntu:ubuntu /var/www
   cd /var/www
   git clone <your-repo-url> bloodbridge-backend
   cd bloodbridge-backend
   ```
2. Create and configure your environment variables:
   ```bash
   nano .env
   ```
   Add the variables (Note that `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` are **NOT** needed because the EC2 instance inherits permissions from the IAM Role attached to it):
   ```env
   PORT=3000
   AWS_REGION=us-east-1
   # Add any other config vars, but NO secrets/credentials
   ```
3. Install dependencies:
   ```bash
   npm install --production
   ```

### Step 5: Start the Backend with PM2
PM2 keeps your Express application running continuously in the background and restarts it on crashes:
```bash
# Start backend server
pm2 start src/index.js --name "bloodbridge-api"

# Configure PM2 to start on system boot
pm2 startup systemd
```
*(Copy and execute the output command from `pm2 startup` to enable boot integration)*
```bash
# Save the current process list
pm2 save
```

### Step 6: Configure Nginx Reverse Proxy
1. Create a server block config for your domain or subdomain:
   ```bash
   sudo nano /etc/nginx/sites-available/bloodbridge-api
   ```
2. Paste the following configuration (replace `api.yourdomain.com` with your actual domain name or use your public EC2 IP for testing):
   ```nginx
   server {
       listen 80;
       server_name api.yourdomain.com;

       location / {
           proxy_pass http://localhost:3000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_cache_bypass $http_upgrade;
           
           # CORS headers setup (Alternative to handling it entirely in Express)
           proxy_set_header Access-Control-Allow-Origin *;
           proxy_set_header Access-Control-Allow-Methods 'GET, POST, OPTIONS, PUT, DELETE';
       }
   }
   ```
3. Enable the configuration and restart Nginx:
   ```bash
   sudo ln -s /etc/nginx/sites-available/bloodbridge-api /etc/nginx/sites-enabled/
   sudo rm /etc/nginx/sites-enabled/default # Remove default site
   sudo nginx -t # Test nginx configuration syntax
   sudo systemctl restart nginx
   ```

### Step 7: Enable HTTPS (SSL) with Let's Encrypt Certbot
To secure communications:
```bash
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx -d api.yourdomain.com
```
Follow the interactive prompt to obtain and configure the SSL certificate. Certbot automatically configures auto-renewal.

---

## Part 2: Deploying the Frontends on AWS S3

You have two frontend directories:
1. **Admin Console**: `bloodbridge-frontend`
2. **Hospital Console**: `bloodbridge-hospital-frontend`

Repeat the following configuration steps for **each** frontend.

### Step 1: Update API URL in Frontend
Open the source code of both frontend applications and modify `BACKEND_URL` to point to your new EC2 API endpoint:
* In `bloodbridge-frontend/src/App.jsx` and `bloodbridge-hospital-frontend/src/App.jsx`:
  ```javascript
  const BACKEND_URL = 'https://api.yourdomain.com' // Replace with your EC2 API domain
  ```

### Step 2: Build the Production Bundle
Run the build script in both frontend directories. This outputs an optimized `dist` folder:
```bash
# For Admin console
cd bloodbridge-frontend
npm run build

# For Hospital console
cd ../bloodbridge-hospital-frontend
npm run build
```

### Step 3: Create and Configure S3 Buckets
1. Open the **Amazon S3 Console**.
2. Click **Create Bucket**.
3. Specify a bucket name (e.g. `bloodbridge-admin-portal` and `bloodbridge-hospital-portal`).
4. Select your Region (matching the backend, e.g. `us-east-1`).
5. **Uncheck** "Block *all* public access" (required for public static hosting, though if using CloudFront CDN later you can re-enable blocking and route traffic using OAC). Check the acknowledgment box.
6. Click **Create bucket**.

### Step 4: Enable Static Website Hosting
Inside the bucket details for **each** created bucket:
1. Go to the **Properties** tab.
2. Scroll to the bottom and edit **Static website hosting**.
3. Set to **Enable**.
4. Set **Index document** to `index.html`.
5. Set **Error document** to `index.html` (crucial for Single Page Applications (SPA) router fallbacks).
6. Save changes. Note down the **Bucket website endpoint** (e.g., `http://bloodbridge-admin-portal.s3-website-us-east-1.amazonaws.com`).

### Step 5: Configure Bucket Policy (Public Read)
Go to the **Permissions** tab and edit the **Bucket policy**. Paste the following policy to allow general public access to view the static site (replace `YOUR_BUCKET_NAME` with the actual bucket name):
```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Sid": "PublicReadGetObject",
            "Effect": "Allow",
            "Principal": "*",
            "Action": "s3:GetObject",
            "Resource": "arn:aws:s3:::YOUR_BUCKET_NAME/*"
        }
    ]
}
```

### Step 6: Upload Build Artifacts
Using the AWS Console or the AWS CLI:
```bash
# Upload Admin Console build files
aws s3 sync bloodbridge-frontend/dist/ s3://bloodbridge-admin-portal --delete

# Upload Hospital Console build files
aws s3 sync bloodbridge-hospital-frontend/dist/ s3://bloodbridge-hospital-portal --delete
```
Verify that opening the S3 Bucket website endpoint displays the applications correctly.

---

## Part 3: Verify Cross-Origin Resource Sharing (CORS)

Make sure your backend configuration handles requests coming from your two S3 endpoints:
In your backend `src/index.js` configuration, adjust CORS middleware origins to explicitly white-list the S3 website URLs or domain names:
```javascript
const cors = require('cors');

const allowedOrigins = [
  'http://bloodbridge-admin-portal.s3-website-us-east-1.amazonaws.com',
  'http://bloodbridge-hospital-portal.s3-website-us-east-1.amazonaws.com',
  'http://localhost:5174', // local admin dev
  'http://localhost:5175'  // local hospital dev
];

app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if(!origin) return callback(null, true);
    if(allowedOrigins.indexOf(origin) === -1){
      const msg = 'The CORS policy for this site does not allow access from the specified Origin.';
      return callback(new Error(msg), false);
    }
    return callback(null, true);
  },
  credentials: true
}));
```
Restart the PM2 API process after modifying origin config:
```bash
pm2 restart bloodbridge-api
```
