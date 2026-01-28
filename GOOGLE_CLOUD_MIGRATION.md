# PostgreSQL Migration to Google Cloud - Complete Guide

## Step 1: Set Up Google Cloud SQL Instance

### 1.1 Create a Cloud SQL Instance
1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Navigate to **SQL** → **Instances**
3. Click **Create Instance**
4. Choose **PostgreSQL**
5. Configure:
   - **Instance ID**: `tribe-tracker-db`
   - **Database version**: PostgreSQL 15 (or latest)
   - **Region**: Choose closest to your users (e.g., `us-central1`)
   - **Zonal availability**: Multiple zones (for HA)
   - **Machine type**: `db-f1-micro` (for testing/small apps)
   - **Storage**: 10GB SSD
   - **Enable automatic backups**: ✓

6. Click **Create Instance** and wait 5-10 minutes

### 1.2 Configure Connectivity
1. Go to your instance → **Connections** tab
2. Click **Add Network**
3. Choose one of:
   - **Cloud Shell IP**: If deploying to Cloud Run/App Engine
   - **Your Public IP**: If deploying from on-premises
   - **0.0.0.0/0**: Development only (INSECURE!)

### 1.3 Create Database User
1. Go to **Users** tab
2. Click **Create User**
3. User: `tribe_tracker_user`
4. Generate secure password (copy it)

### 1.4 Create Database
1. Go to **Databases** tab
2. Click **Create Database**
3. Database name: `tribe_tracker`
4. Charset: `UTF8`
5. Click Create

---

## Step 2: Get Connection String

### From Google Cloud Console:
1. Go to your instance → **Overview** tab
2. Find **Public IP address** (e.g., `34.x.x.x`)
3. Connection string format:
```
postgresql://tribe_tracker_user:PASSWORD@34.x.x.x:5432/tribe_tracker
```

Or use the **Cloud SQL Auth Proxy** for more security:
```
postgresql://tribe_tracker_user:PASSWORD@/tribe_tracker?host=/cloudsql/PROJECT_ID:REGION:INSTANCE_ID
```

---

## Step 3: Update Environment Variables

### Option A: Local Development (.env file)

Update your `.env` file with Google Cloud credentials:

```env
# PostgreSQL Configuration (Google Cloud SQL)
DB_HOST=34.x.x.x
DB_PORT=5432
DB_USER=tribe_tracker_user
DB_PASSWORD=your_secure_password_here
DB_NAME=tribe_tracker

# Local File Upload Configuration
UPLOAD_DIR=./uploads

# Email OTP Configuration (Gmail example)
EMAIL_USER=parigamapp@gmail.com
EMAIL_PASSWORD=uogt sktw hsjp uqnm
EMAIL_FROM=Parigam <noreply@parigam.com>
```

### Option B: Production Deployment (Cloud Run)

Set environment variables:
```bash
gcloud run services update hello-ts \
  --set-env-vars=DB_HOST=34.x.x.x \
  --set-env-vars=DB_PORT=5432 \
  --set-env-vars=DB_USER=tribe_tracker_user \
  --set-env-vars=DB_PASSWORD=your_secure_password_here \
  --set-env-vars=DB_NAME=tribe_tracker
```

---

## Step 4: Migrate Data (Optional)

### If migrating from local PostgreSQL:

```bash
# Export local database
pg_dump -h localhost -U postgres -d tribe_tracker > backup.sql

# Import to Google Cloud
psql -h 34.x.x.x -U tribe_tracker_user -d tribe_tracker < backup.sql
```

Or use Cloud SQL Import feature:
1. Go to Cloud SQL Instance → **Import**
2. Upload your SQL backup file
3. Choose database: `tribe_tracker`

### Or let TypeORM create tables:
- Keep `synchronize: true` in code
- Restart application
- TypeORM will auto-create all tables

---

## Step 5: Test Connection

### Local Testing:

```bash
# Test connection with psql
psql -h 34.x.x.x -U tribe_tracker_user -d tribe_tracker -c "SELECT 1"
```

### Or in your app:

Add this temporary test endpoint (remove after testing):

```typescript
app.get('/test-db', async (req, res) => {
  try {
    const result = await userRepo.count();
    res.json({ 
      success: true, 
      message: 'Database connected successfully',
      userCount: result 
    });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});
```

Then visit: `http://localhost:3000/test-db`

---

## Step 6: Verify Application Works

1. Restart your application:
```bash
npm run build
npm start
```

2. Check logs for:
```
PostgreSQL Database connected
TypeORM Entities: user, message, tribe, tribe_member, expense, tribe_media, trip
```

3. Test key features:
- [ ] User login
- [ ] Send/receive messages
- [ ] Create tribes
- [ ] Upload media
- [ ] View expenses

---

## Security Best Practices

### 1. Use Cloud SQL Auth Proxy (RECOMMENDED)

Instead of exposing database to internet:

```bash
# Install Cloud SQL Auth Proxy
gcloud components install cloud_sql_proxy

# Run locally
cloud_sql_proxy -instances=PROJECT_ID:REGION:INSTANCE_ID=tcp:5432 &

# Then connect to localhost:5432
```

Update `.env`:
```env
DB_HOST=localhost
DB_PORT=5432
```

### 2. Restrict Network Access

- Don't use `0.0.0.0/0`
- Add only your IP addresses
- Use VPC peering for production

### 3. Enable SSL

For Cloud SQL Auth Proxy, SSL is automatic.

If using direct connection, enable SSL:
```env
DB_SSL=true
```

And update code:
```typescript
const AppDataSource = new DataSource({
  // ... other config
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});
```

### 4. Backup Configuration

- Enable automatic backups (already done in Step 1.1)
- Set retention to 30 days minimum
- Test restore procedures regularly

### 5. Monitor Database

In Google Cloud Console:
1. Go to your instance → **Metrics**
2. Monitor:
   - CPU Utilization
   - Memory Usage
   - Disk I/O
   - Connections

---

## Troubleshooting

### Connection Refused
```
Error: connect ECONNREFUSED 34.x.x.x:5432
```
**Solutions:**
- Verify public IP is correct
- Check firewall/security group allows port 5432
- Ensure your IP is whitelisted in Cloud SQL

### Authentication Failed
```
Error: password authentication failed
```
**Solutions:**
- Verify username and password
- Reset password in Cloud SQL console
- Check database name is correct

### Connection Timeout
```
Error: connection timeout
```
**Solutions:**
- Check network connectivity: `ping 34.x.x.x`
- Verify region isn't too far away
- Use Cloud SQL Auth Proxy instead

### Synchronize Errors
```
Error: relation "user" does not exist
```
**Solutions:**
- Ensure TypeORM `synchronize: true`
- Check database user has CREATE permissions
- Manually create tables if needed

---

## Rollback Plan

If you need to go back to local database:

```env
# Revert .env to local
DB_HOST=127.0.0.1
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=
DB_NAME=tribe_tracker
```

Then restart application.

---

## Maintenance Tasks

### Regular Backups
```bash
# Automatic: Already configured in Cloud SQL
# Manual backup:
gcloud sql backups create \
  --instance=tribe-tracker-db \
  --description="Manual backup $(date +%Y-%m-%d)"
```

### Monitor Disk Usage
```bash
gcloud sql instances describe tribe-tracker-db --format='value(currentDiskSize)'
```

### Update Database Version
Cloud SQL handles automatic minor updates. For major versions, schedule maintenance window.

---

## Deployment Options

### Option 1: Cloud Run (Recommended)
```bash
gcloud run deploy hello-ts \
  --source . \
  --platform managed \
  --region us-central1 \
  --set-env-vars=DB_HOST=34.x.x.x,DB_PORT=5432,...
```

### Option 2: Compute Engine
1. Create VM instance
2. Deploy application
3. Set environment variables
4. Ensure VPC allows SQL connection

### Option 3: App Engine
```yaml
# app.yaml
env: standard
runtime: nodejs20

env_variables:
  DB_HOST: "34.x.x.x"
  DB_PORT: "5432"
  DB_USER: "tribe_tracker_user"
  DB_PASSWORD: "your_password"
  DB_NAME: "tribe_tracker"
```

---

## Cost Estimation

| Component | Pricing | Monthly Cost |
|-----------|---------|--------------|
| Cloud SQL (db-f1-micro) | ~$24/month | $24 |
| Storage (10GB SSD) | ~$1.70/GB | $17 |
| Backups | ~$0.026/GB | $3 |
| Networking | First 1GB free | $0 |
| **Total** | | **~$44/month** |

---

## Support & Documentation

- [Google Cloud SQL Documentation](https://cloud.google.com/sql/docs)
- [Cloud SQL Best Practices](https://cloud.google.com/sql/docs/postgres/best-practices)
- [Cloud SQL Pricing](https://cloud.google.com/sql/pricing)
- [TypeORM PostgreSQL Driver](https://typeorm.io/driver/postgres)

